import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { VoteSession } from './index';

const key = (uid: string) => `vote-seen:${uid}`;
/** 이보다 오래된 결과는 새로 알리지 않는다. 앱을 새로 깔았을 때 몇 달 전 결과가 튀어나오지 않게 한다. */
const NEWS_DAYS = 7;

/** 이 휴대폰에서 마지막으로 본 결과. 상대가 나중에 골라 공개된 결과를 캘린더에서 알리고, 들어올 때 한 번 먼저 보여 주는 데 쓴다. */
export function useSeenResult(uid: string): { isNew: (round: VoteSession) => boolean; see: (round: VoteSession) => void } {
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  // 다른 화면에서 보고 돌아올 수 있어 화면이 보일 때마다 다시 읽는다.
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    let alive = true;
    AsyncStorage.getItem(key(uid)).catch(() => null).then(id => { if (alive) setSeen(id); });
    return () => { alive = false; };
  }, [uid]));

  const isNew = useCallback((round: VoteSession) =>
    seen !== undefined && seen !== round.id && Date.now() - (round.revealedAt?.getTime() ?? Date.now()) < NEWS_DAYS * 86_400_000, [seen]);
  const see = useCallback((round: VoteSession) => {
    setSeen(round.id);
    AsyncStorage.setItem(key(uid), round.id).catch(() => {});
  }, [uid]);
  return { isNew, see };
}
