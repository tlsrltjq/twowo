import { Href, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useFeatures } from '../../core/features/useFeatures';
import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { iGa } from '../../core/utils/josa';
import { useBackOnline } from '../../core/utils/useOffline';
import { Compliment, getComplimentSummary, subscribeUnreadCompliments } from '../../features/compliment-jar';
import { getBingoSummary } from '../../features/couple-bingo';
import { getMomentsSummary } from '../../features/first-moments';
import { getWishlistSummary } from '../../features/gift-wishlist';
import { getPlaylistSummary } from '../../features/our-playlist';

export interface RecordRow {
  id: string;
  title: string;
  route: Href;
  /** 최근 한 줄. 아직 모르면 undefined */
  sub: string | undefined;
  /** 개수. 비어 있으면 '시작하기'. 아직 모르면 undefined, 읽지 못했으면 null */
  right: string | null | undefined;
  isNew: boolean;
}

interface Summary { sub: string | null; right: string | null }
type Loaded = Record<string, Summary | 'failed'>;

/** 개수 읽기는 한 번에 여럿을 보내 가끔 하나가 끊긴다. 잠깐 뒤 한 번만 다시 읽는다. */
const RETRY_AFTER = 1500;
const twice = <T,>(read: () => Promise<T>): Promise<T> => read().catch(() => new Promise<void>(done => setTimeout(done, RETRY_AFTER)).then(read));

const line = ({ count, latest }: { count: number; latest: string | null }): Summary => ({ sub: latest, right: count > 0 ? String(count) : null });

const RECORDS: { id: string; title: string; route: Href; read: (coupleId: string, uid: string) => Promise<Summary> }[] = [
  { id: 'first-moments', title: '처음 한 것들', route: '/(features)/first-moments', read: async c => line(await getMomentsSummary(c)) },
  {
    id: 'couple-bingo', title: '데이트 빙고', route: '/(features)/bingo',
    read: async c => {
      const board = await getBingoSummary(c);
      return board ? { sub: board.lines > 0 ? `${board.lines}줄 완성` : null, right: `${board.checked}/25` } : { sub: null, right: null };
    },
  },
  { id: 'our-playlist', title: '플레이리스트', route: '/(features)/our-playlist', read: async c => line(await getPlaylistSummary(c)) },
  { id: 'compliment-jar', title: '칭찬 저금통', route: '/(features)/compliment-jar', read: async (c, uid) => line(await getComplimentSummary(c, uid)) },
  { id: 'gift-wishlist', title: '선물 위시리스트', route: '/(features)/gift-wishlist', read: async c => line(await getWishlistSummary(c)) },
];

/** 쌓는 기록 다섯 줄. 개수는 탭에 들어올 때마다 다시 읽고, 안 읽은 칭찬은 실시간으로 맨 위에 올린다. */
export function useRecords(): { rows: RecordRow[]; loading: boolean } {
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner } = useMembers();
  const { isOn, ready } = useFeatures();
  const [loaded, setLoaded] = useState<Loaded>({});
  const shown = useMemo(() => (ready ? RECORDS.filter(r => isOn(r.id)) : []), [ready, isOn]);
  const unread = useLive<Compliment[]>(
    coupleId && me.uid && ready && isOn('compliment-jar') ? `us:${coupleId}:unread` : null, (next, fail) => subscribeUnreadCompliments(coupleId!, me.uid, next, fail),
  );
  const newCount = unread.data?.length ?? 0;

  const load = useCallback(() => {
    if (!coupleId || !me.uid) return;
    let alive = true;
    for (const record of shown) {
      twice(() => record.read(coupleId, me.uid))
        .then(summary => { if (alive) setLoaded(prev => ({ ...prev, [record.id]: summary })); })
        .catch(error => {
          console.warn(`[us] ${record.id} 를 읽지 못했어요`, error);
          // 전에 읽은 값이 있으면 그대로 둔다.
          if (alive) setLoaded(prev => ({ ...prev, [record.id]: prev[record.id] ?? 'failed' }));
        });
    }
    return () => { alive = false; };
  }, [coupleId, me.uid, shown]);
  useFocusEffect(load);
  useBackOnline(load);
  useEffect(() => { setLoaded({}); }, [coupleId]);

  const rows = shown.map((record): RecordRow => {
    const summary = loaded[record.id];
    const isNew = record.id === 'compliment-jar' && newCount > 0;
    return {
      id: record.id, title: record.title, route: record.route, isNew,
      sub: isNew ? (newCount > 1 ? `${iGa(partner.name)} 넣은 칭찬이 ${newCount}개 있어요` : `${iGa(partner.name)} 새로 넣었어요`)
        : summary === 'failed' ? '불러오지 못했어요' : summary?.sub ?? undefined,
      right: summary === 'failed' ? null : summary && (summary.right ?? '시작하기'),
    };
  });
  return { rows: rows.sort((a, b) => Number(b.isNew) - Number(a.isNew)), loading: !ready };
}
