import { doc, onSnapshot } from 'firebase/firestore';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { db } from '../config/firebase';
import type { Couple } from '../couple/types';
import { listenDoc } from '../firestore-hooks/listen';
import { useAuthStore } from '../stores/auth.store';
import { toKSTYMD } from '../utils/date';
import { recallMembers, rememberMembers } from './cache';

export interface Member {
  uid: string;
  /** 이름을 아직 안 적은 사람은 '나' 또는 '상대방' */
  name: string;
  photo: string | null;
  /** 사진이 없을 때 쓰는 원의 색 */
  tone: 0 | 1;
}

export interface Members {
  me: Member;
  partner: Member;
  couple: Couple | null;
  /** 사귄 날 'YYYY-MM-DD'. 정하지 않았으면 연결한 날. 아직 모르면 null */
  since: string | null;
  /** 아직 아무것도 읽지 못했다. 기기에 남은 값이 있으면 false 다. */
  loading: boolean;
  error: boolean;
  retry: () => void;
}

interface Loaded {
  couple: Couple | null;
  users: Record<string, { name: string; photo: string | null }>;
  /** 읽지 못했거나 문서가 없는 사람. 상대가 계정을 지우면 여기에 든다. 마지막으로 본 이름이 있으면 그것을 계속 쓴다. */
  unreadable: Record<string, true>;
  error: boolean;
}

const EMPTY: Loaded = { couple: null, users: {}, unreadable: {}, error: false };
const MembersContext = createContext<Members | null>(null);

// 이 값들은 앱의 맨 위에서 읽는다. 여기서 던지면 앱 전체가 멈추므로, 뜻밖의 값은 없는 것으로 본다.
const asText = (value: unknown) => (typeof value === 'string' ? value : null);
function asDate(value: unknown): Date | undefined {
  if (value instanceof Date) return value;
  return typeof (value as { toDate?: unknown } | null | undefined)?.toDate === 'function' ? (value as { toDate(): Date }).toDate() : undefined;
}

function readCouple(id: string, data: Record<string, unknown>): Couple {
  const { createdAt, anniversaryDate, disconnectedAt, ...rest } = data;
  const couple = { ...rest, id, createdAt: asDate(createdAt) ?? new Date() } as Couple;
  const [met, ended] = [asDate(anniversaryDate), asDate(disconnectedAt)];
  if (met) couple.anniversaryDate = met;
  if (ended) couple.disconnectedAt = ended;
  return couple;
}

/**
 * 커플 문서와 두 사람의 프로필을 앱 전체에서 한 번만 구독한다. 화면은 useMembers 로 읽는다.
 * 켜자마자 이 기기에 남은 값으로 그리고, 서버 값이 오면 바꾼다.
 */
export function MembersProvider({ children }: { children: ReactNode }) {
  const uid = useAuthStore(s => s.user?.uid ?? null);
  const coupleId = useAuthStore(s => s.coupleId);
  const [state, setState] = useState<Loaded & { coupleId: string | null }>({ ...EMPTY, coupleId: null });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);

  const loaded = state.coupleId === coupleId ? state : EMPTY;
  const partnerUid = loaded.couple?.memberIds.find(id => id !== uid) ?? null;

  useEffect(() => {
    setState(prev => (prev.coupleId === coupleId ? { ...prev, error: false } : { ...EMPTY, coupleId }));
    if (!uid || !coupleId) return;
    let alive = true;
    void recallMembers(uid, coupleId).then(saved => {
      if (alive && saved) setState(prev => (prev.couple ? prev : { ...prev, couple: saved.couple, users: { ...saved.users, ...prev.users } }));
    });
    const stop = onSnapshot(
      doc(db, 'couples', coupleId),
      snap => { if (snap.exists()) setState(prev => ({ ...prev, couple: readCouple(snap.id, snap.data()), error: false })); },
      () => setState(prev => ({ ...prev, error: true })),
    );
    return () => { alive = false; stop(); };
  }, [uid, coupleId, attempt]);

  useEffect(() => {
    if (!uid || !coupleId) return;
    const stops = [uid, partnerUid].filter((id): id is string => id !== null).map(id => {
      const lost = () => setState(prev => ({ ...prev, unreadable: { ...prev.unreadable, [id]: true } }));
      return listenDoc(
        doc(db, 'users', id),
        snap => { const { displayName, photo } = snap.data()!; return { name: asText(displayName)?.trim() ?? '', photo: asText(photo) }; },
        person => { if (person) setState(prev => ({ ...prev, users: { ...prev.users, [id]: person } })); else lost(); },
        lost,
      );
    });
    return () => stops.forEach(stop => stop());
  }, [uid, coupleId, partnerUid, attempt]);

  useEffect(() => {
    if (!uid || !coupleId || !partnerUid || !loaded.couple || !loaded.users[uid] || !loaded.users[partnerUid]) return;
    void rememberMembers(uid, { coupleId, couple: loaded.couple, users: loaded.users });
  }, [uid, coupleId, partnerUid, loaded.couple, loaded.users]);

  const value = useMemo<Members>(() => {
    const { couple, users, unreadable, error } = loaded;
    const known = (id: string) => users[id] !== undefined || unreadable[id] === true;
    const mineFirst = couple?.memberIds[0] === uid;
    const member = (id: string | null, fallback: string, tone: 0 | 1): Member => ({
      uid: id ?? '', name: (id && users[id]?.name) || fallback, photo: (id && users[id]?.photo) || null, tone,
    });
    const met = couple?.anniversaryDate ?? couple?.createdAt;
    const ready = couple && uid && known(uid) && (!partnerUid || known(partnerUid));
    return {
      me: member(uid, '나', mineFirst ? 0 : 1),
      partner: member(partnerUid, '상대방', mineFirst ? 1 : 0),
      couple, since: met ? toKSTYMD(met) : null,
      loading: !ready && !error, error: error && !couple, retry,
    };
  }, [loaded, uid, partnerUid, retry]);

  return <MembersContext.Provider value={value}>{children}</MembersContext.Provider>;
}

const OUTSIDE: Members = {
  me: { uid: '', name: '나', photo: null, tone: 0 }, partner: { uid: '', name: '상대방', photo: null, tone: 1 },
  couple: null, since: null, loading: true, error: false, retry: () => {},
};

export function useMembers(): Members {
  return useContext(MembersContext) ?? OUTSIDE;
}
