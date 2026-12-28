import {
  collection,
  doc,
  DocumentData,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { getTodayKST } from '../../core/utils/date';

export type MessageType = 'night' | 'morning';

export interface NightMessage {
  id: string;
  coupleId: string;
  userId: string;
  date: string;
  type: MessageType;
  text: string;
  sentAt: Date;
}

function docId(coupleId: string, userId: string, date: string, type: MessageType): string {
  return `${coupleId}_${userId}_${date}_${type}`;
}

function fromFirestore(id: string, data: DocumentData): NightMessage {
  return {
    id,
    coupleId: data.coupleId,
    userId:   data.userId,
    date:     data.date,
    type:     data.type,
    text:     data.text,
    sentAt:   data.sentAt?.toDate() ?? new Date(),
  };
}

// BR-NM1: 결정론적 docId로 setDoc → 덮어쓰기(upsert)
// BR-NM2: 호출 전 text 검증은 UI 책임, 여기서도 guard
export async function sendNightMessage(
  coupleId: string,
  userId: string,
  type: MessageType,
  text: string,
): Promise<void> {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 100) {
    throw new Error('메시지는 1~100자여야 합니다');
  }
  const date = getTodayKST();
  const id   = docId(coupleId, userId, date, type);
  await setDoc(doc(db, 'nightMessages', id), {
    coupleId,
    userId,
    date,
    type,
    text:   trimmed,
    sentAt: serverTimestamp(),
  });
}

export interface MessageHistoryEntry {
  date: string;
  type: MessageType;
  mine: NightMessage | null;
  partner: NightMessage | null;
}

// 과거 메시지 히스토리 (오늘 제외, 날짜 내림차순)
export async function getMessageHistory(
  coupleId: string,
  myUid: string,
  partnerUid: string,
  limitDays = 30,
): Promise<MessageHistoryEntry[]> {
  // 하루에 최대 네 건(두 사람 × 잘자·좋은 아침). 최신 날짜부터 읽어야 오래 쌓여도 최근 기록이 빠지지 않는다.
  const snap = await getDocs(query(
    collection(db, 'nightMessages'),
    where('coupleId', '==', coupleId),
    where('date', '<', getTodayKST()),
    orderBy('date', 'desc'),
    limit(limitDays * 4),
  ));
  const all = snap.docs.map(d => fromFirestore(d.id, d.data() as DocumentData));

  // (date, type) 기준으로 그룹화
  const map = new Map<string, MessageHistoryEntry>();
  all.forEach(m => {
    const key = `${m.date}_${m.type}`;
    const entry = map.get(key) ?? { date: m.date, type: m.type as MessageType, mine: null, partner: null };
    if (m.userId === myUid)           entry.mine    = m;
    else if (m.userId === partnerUid) entry.partner = m;
    map.set(key, entry);
  });

  return Array.from(map.values())
    .sort((a, b) => b.date.localeCompare(a.date) || (a.type === 'night' ? -1 : 1))
    .slice(0, limitDays * 2);
}

// BR-NM3: 오늘 날짜 두 유저 메시지를 실시간 구독
// BR-NM4: date 필드가 오늘(KST)인 문서만 반환
export function subscribeTodayMessages(
  coupleId: string,
  myUid: string,
  partnerUid: string,
  type: MessageType,
  cb: (mine: NightMessage | null, partner: NightMessage | null) => void,
): () => void {
  const today = getTodayKST();
  const q = query(
    collection(db, 'nightMessages'),
    where('coupleId', '==', coupleId),
    where('date', '==', today),
    where('type', '==', type),
  );
  return onSnapshot(
    q,
    (snap) => {
      let mine: NightMessage | null    = null;
      let partner: NightMessage | null = null;
      snap.docs.forEach(d => {
        const msg = fromFirestore(d.id, d.data() as DocumentData);
        if (msg.userId === myUid)           mine    = msg;
        else if (msg.userId === partnerUid) partner = msg;
      });
      cb(mine, partner);
    },
    () => { cb(null, null); },
  );
}
