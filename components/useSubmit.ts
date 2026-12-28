import { useCallback, useRef, useState } from 'react';

import { haptic } from '../design-system/haptics';
import { useAttempt } from './useAttempt';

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
 * 실패로 놓아 준 쓰기가 나중에 닿을 수 있으므로(useAttempt), work 는 다시 해도 결과가 같아야 한다(정해진 문서 ID).
 * quiet 는 끝났을 때의 햅틱을 내지 않는다. 확정할 때 이미 낸 지우기에 쓴다.
 */
export function useSubmit(name: string, { quiet = false }: { quiet?: boolean } = {}): Submit {
  const attempt = useAttempt();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const running = useRef(false);

  const submit = useCallback<Submit['submit']>(async (work, done) => {
    if (running.current) return;
    running.current = true;
    setBusy(true); setFailed(false);
    try {
      await attempt(work);
      if (!quiet) haptic.success();
      done?.();
    } catch (error) {
      console.error(`[${name}] 저장하지 못했어요`, error);
      haptic.warning(); setFailed(true);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [name, attempt, quiet]);

  return { busy, failed, submit, clear: useCallback(() => setFailed(false), []) };
}
