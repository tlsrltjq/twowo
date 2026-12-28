import { useEffect, useState } from 'react';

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

/** 시작 그림을 붙잡아 두는 가장 긴 시간. 더 걸리면 기다리는 화면이 대신 보인다. */
const SPLASH_MAX = 2000;

/**
 * 앱을 켜는 동안의 모습. 갈 곳을 알 때까지 시작 그림을 두고(held),
 * 그다음 처음 열리는 화면은 밀려 들어오지 않고 그 자리에 나타난다(arriving).
 */
export function useOpening(place: Place | null): { held: boolean; arriving: boolean } {
  const waiting = useAuthStore(s => s.waitingForNetwork);
  const [late, setLate] = useState(false);
  const [step, setStep] = useState<{ place: Place | null; before: Place | null }>({ place, before: null });
  if (step.place !== place) setStep({ place, before: step.place });
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), SPLASH_MAX);
    return () => clearTimeout(timer);
  }, []);
  return { held: place === null && !waiting && !late, arriving: step.before === null };
}
