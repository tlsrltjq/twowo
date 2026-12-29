import { useCallback, useEffect, useRef } from 'react';

import { stopRetrying } from '../core/utils/transact';
import { useOffline } from '../core/utils/useOffline';

/** 이만큼 답이 없으면 저장하지 못한 것으로 본다. 느린 통신에서 사진 한 장을 올릴 만큼은 기다린다. */
const GIVE_UP_MS = 60_000;

/**
 * 서버에 쓰는 일 하나를 하고 결과를 돌려준다. 끊겨 있거나, 하는 중에 끊기거나, 오래 답이 없으면 실패로 끝낸다.
 * Firestore 의 쓰기는 인터넷이 없으면 끝나지도 실패하지도 않기 때문이다. 놓아 준 쓰기가 나중에 닿을 수는 있다(트랜잭션은 더 해 보지 않는다).
 */
export function useAttempt(): <T>(work: () => Promise<T>) => Promise<T> {
  const offline = useOffline();
  /** 확인 창에 답하는 사이 끊겼을 수 있어, 화면을 그릴 때가 아니라 시작할 때의 상태를 본다. */
  const now = useRef(offline);
  /** 하는 중인 일을 그만 기다리게 하는 함수들 */
  const stops = useRef(new Set<(why: string) => void>());
  useEffect(() => {
    now.current = offline;
    if (offline) stops.current.forEach(stop => stop('저장하는 중에 인터넷이 끊김'));
  }, [offline]);

  return useCallback(async <T>(work: () => Promise<T>): Promise<T> => {
    if (now.current) throw new Error('인터넷에 연결되어 있지 않음');
    let stop!: (why: string) => void;
    const stopped = new Promise<never>((_, reject) => { stop = why => { stopRetrying(); reject(new Error(why)); }; });
    stops.current.add(stop);
    const timer = setTimeout(() => stop('답이 없음'), GIVE_UP_MS);
    try {
      return await Promise.race([work(), stopped]);
    } finally {
      clearTimeout(timer);
      stops.current.delete(stop);
    }
  }, []);
}
