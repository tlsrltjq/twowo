import { useCallback, useEffect, useRef, useState } from 'react';

import { useOffline } from '../core/utils/useOffline';
import { haptic } from '../design-system/haptics';

/** 이만큼 답이 없으면 저장하지 못한 것으로 보고 버튼을 푼다. 느린 통신에서 사진 한 장을 올릴 만큼은 기다린다. */
const GIVE_UP_MS = 60_000;

export interface Submit {
  busy: boolean;
  failed: boolean;
  /** work 가 끝나면 done 을 부른다. 실패하면 failed 가 켜지고 화면은 그대로 남는다. */
  submit: (work: () => Promise<unknown>, done?: () => void) => Promise<void>;
  /** 실패 표시를 지운다 */
  clear: () => void;
}

/**
 * 저장·보내기 버튼 하나의 진행과 실패를 맡는다. 화면이 다시 그려지기 전에 두 번 눌러도 한 번만 한다.
 * Firestore 의 쓰기는 인터넷이 없으면 끝나지도 실패하지도 않는다. 그래서 끊겨 있거나 하는 중에 끊기면 여기서 실패로 알린다.
 * 그렇게 놓아 준 쓰기가 나중에 닿을 수 있으므로, work 는 다시 해도 결과가 같아야 한다(정해진 문서 ID).
 * quiet 는 끝났을 때의 햅틱을 내지 않는다. 확정할 때 이미 낸 지우기에 쓴다.
 */
export function useSubmit(name: string, { quiet = false }: { quiet?: boolean } = {}): Submit {
  const offline = useOffline();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  /** 하는 중이면 그만 기다리게 하는 함수 */
  const giveUp = useRef<((why: string) => void) | null>(null);

  useEffect(() => { if (offline) giveUp.current?.('저장하는 중에 인터넷이 끊김'); }, [offline]);

  const submit = useCallback<Submit['submit']>(async (work, done) => {
    if (giveUp.current) return;
    const stopped = new Promise<never>((_, reject) => { giveUp.current = why => reject(new Error(why)); });
    setBusy(true); setFailed(false);
    const timer = setTimeout(() => giveUp.current?.('답이 없음'), GIVE_UP_MS);
    try {
      if (offline) throw new Error('인터넷에 연결되어 있지 않음');
      await Promise.race([work(), stopped]);
      if (!quiet) haptic.success();
      done?.();
    } catch (error) {
      console.error(`[${name}] 저장하지 못했어요`, error);
      haptic.warning(); setFailed(true);
    } finally {
      clearTimeout(timer);
      giveUp.current = null;
      setBusy(false);
    }
  }, [name, offline, quiet]);

  return { busy, failed, submit, clear: useCallback(() => setFailed(false), []) };
}
