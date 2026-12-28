import { authMessage } from '../../core/auth/errors';
import { useAuthStore } from '../../core/stores/auth.store';
import { useOffline } from '../../core/utils/useOffline';
import { useSubmit } from '../useSubmit';
import { typedEmail } from './typedEmail';

/** 가입·로그인 단추. 들어간 뒤 계정을 확인하는 동안에도 진행 표시를 그대로 둔다. */
export function useEnter(name: string) {
  const offline = useOffline();
  const checking = useAuthStore(s => s.loading);
  const { busy, why, submit, clear } = useSubmit(name, { quiet: true });
  return {
    offline, busy: busy || checking, why, clear,
    /** 단추 위에 둘 한 줄 */
    message: offline ? '인터넷 연결을 확인해 주세요' : why ? authMessage(why) : null,
    enter: (work: () => Promise<unknown>) => submit(work, typedEmail.forget),
  };
}
