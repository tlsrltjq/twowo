import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getTodayKST, msUntilNextKSTMidnight } from './date';

/**
 * 오늘(KST) 'YYYY-MM-DD'. 앱이 다시 앞으로 올 때와 자정에 새로 계산한다.
 * "오늘" 문서를 구독하는 화면은 이 값을 effect 의존성에 넣어 새 날의 문서로 갈아탄다.
 */
export function useTodayKST(): string {
  const [today, setToday] = useState(getTodayKST);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      setToday(getTodayKST());
      clearTimeout(timer);
      // 타이머가 조금 일찍 깨도 날짜가 넘어가 있도록 1초 여유를 둔다.
      timer = setTimeout(sync, msUntilNextKSTMidnight() + 1000);
    };
    sync();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') sync(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, []);

  return today;
}
