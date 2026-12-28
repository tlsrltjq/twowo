import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/**
 * 일이 끝난 화면을 닫는다. screens 는 닫을 화면 수이고, 0 이면 아직 끝나지 않은 것이다.
 * 끝난 자리에서 바로 router.back() 을 부르면 맨 위의 화면이 닫힌다. 이미 밀어서 나갔으면 그 앞의 화면이, 저장하는 사이 알림을 눌렀으면
 * 그 알림이 연 화면이 닫힌다. 그래서 이 화면이 보일 때만 닫고, 가려져 있으면 돌아왔을 때 닫는다.
 */
export function useClose(screens: number): void {
  useFocusEffect(useCallback(() => {
    if (screens === 1) router.back();
    else if (screens > 1) router.dismiss(screens);
  }, [screens]));
}

/** 저장이 끝나면 부르는 함수. 이 화면을 닫는다. */
export function useCloseWhenDone(): () => void {
  const [done, setDone] = useState(false);
  useClose(done ? 1 : 0);
  return useCallback(() => setDone(true), []);
}
