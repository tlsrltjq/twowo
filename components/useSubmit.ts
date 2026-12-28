import { useCallback, useRef, useState } from 'react';

import { haptic } from '../design-system/haptics';
import { useAttempt } from './useAttempt';

export interface Submit {
  busy: boolean;
  failed: boolean;
  /** 실패한 까닭. 서버가 돌려준 것을 화면의 말로 바꿀 때 쓴다. */
  why: unknown;
  /** work 가 끝나면 done 을 부른다. 실패하면 failed 가 켜지고 화면은 그대로 남는다. */
  submit: (work: () => Promise<unknown>, done?: () => void) => Promise<void>;
  /** 실패 표시를 지운다 */
  clear: () => void;
}

/**
 * 저장·보내기 버튼 하나의 진행과 실패를 맡는다. 화면이 다시 그려지기 전에 두 번 눌러도 한 번만 한다.
 * 실패로 놓아 준 쓰기가 나중에 닿을 수 있으므로(useAttempt), work 는 다시 해도 결과가 같아야 한다(정해진 문서 ID).
 * quiet 는 끝났을 때의 햅틱을 내지 않는다. 확정할 때 이미 낸 지우기에 쓴다.
 * patient 는 오래 걸리거나 중간에 끊겨도 놓지 않고 끝까지 기다린다. 놓아 준 뒤에 몰래 계속되면 안 되는 계정 삭제에 쓴다.
 */
export function useSubmit(name: string, { quiet = false, patient = false }: { quiet?: boolean; patient?: boolean } = {}): Submit {
  const attempt = useAttempt();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [why, setWhy] = useState<unknown>(null);
  const running = useRef(false);

  const submit = useCallback<Submit['submit']>(async (work, done) => {
    if (running.current) return;
    running.current = true;
    setBusy(true); setFailed(false);
    try {
      await (patient ? work() : attempt(work));
      if (!quiet) haptic.success();
      done?.();
    } catch (error) {
      console.error(`[${name}] 저장하지 못했어요`, error);
      haptic.warning(); setWhy(error); setFailed(true);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [name, attempt, quiet, patient]);

  return { busy, failed, why: failed ? why : null, submit, clear: useCallback(() => setFailed(false), []) };
}
