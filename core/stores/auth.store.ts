import { User } from 'firebase/auth';
import { create } from 'zustand';

import type { SetupStep } from '../auth/setup';
import type { Ended } from '../couple/connection';

export interface AuthState {
  user: User | null;
  /** 두 사람이 이어진 커플. 혼자 초대를 기다리거나 끊긴 동안에는 null */
  coupleId: string | null;
  /** 끊긴 연결. 되돌리거나 새로 연결하면 없어진다. */
  ended: Ended | null;
  /** 아직 이름을 적지 않았다 */
  needsName: boolean;
  /** 연결한 뒤에 남은 걸음 */
  setup: SetupStep | null;
  /** 로그인과 연결을 확인하는 중 */
  loading: boolean;
  /** 그 확인이 앱을 켤 때가 아니라 로그인하거나 가입한 뒤의 것이다 */
  signingIn: boolean;
  /** 지우다 만 계정이라 삭제를 마저 해야 한다 */
  accountDeletionPending: boolean;
  /** 연결을 확인하지 못했고 기억한 연결도 없어 인터넷을 기다리는 중 */
  waitingForNetwork: boolean;
}

/** 로그인과 연결의 상태. core/auth/session.ts 가 채우고, 화면은 읽는다. */
export const useAuthStore = create<AuthState>()(() => ({
  user: null, coupleId: null, ended: null, needsName: false, setup: null, loading: true, signingIn: false, accountDeletionPending: false, waitingForNetwork: false,
}));
