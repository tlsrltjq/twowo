import { AuthState, useAuthStore } from '../stores/auth.store';

/** 지금 상태에서 있어야 할 곳 */
export type Place =
  | 'welcome'   // 로그인 전
  | 'deleting'  // 지우다 만 계정
  | 'profile'   // 가입 2단계
  | 'connect'   // 3단계
  | 'since'     // 4단계
  | 'cover'     // 5단계
  | 'ended'     // 연결이 끊김
  | 'app';

/** 아직 확인하는 중이면 null. 로그인한 뒤의 확인은 로그인 화면에서 기다린다. */
export function placeOf(s: AuthState): Place | null {
  if (s.loading) return s.signingIn && !s.waitingForNetwork ? 'welcome' : null;
  if (!s.user) return 'welcome';
  if (s.accountDeletionPending) return 'deleting';
  if (s.needsName) return 'profile';
  if (s.ended) return 'ended';
  if (!s.coupleId) return 'connect';
  return s.setup ?? 'app';
}

/** 화면 묶음을 여닫는 데 쓴다. 화면은 스스로 이동하지 않고, 상태가 바뀌면 들어갈 수 있는 화면이 바뀐다. */
export const usePlace = (): Place | null => useAuthStore(placeOf);
