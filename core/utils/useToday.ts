import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getTodayKST, msUntilNextKSTMidnight, toKSTTime } from './date';

const HOUR_MS = 3_600_000;

/** 시각에서 뽑은 값. 다음에 바뀔 때와 앱이 다시 앞으로 올 때 새로 계산한다. */
function useClock<T extends string | number>(read: () => T, msUntilNext: () => number): T {
  const [value, setValue] = useState(read);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      setValue(read());
      clearTimeout(timer);
      // 타이머가 조금 일찍 깨도 값이 넘어가 있도록 1초 여유를 둔다.
      timer = setTimeout(sync, msUntilNext() + 1000);
    };
    sync();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') sync(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [read, msUntilNext]);

  return value;
}

/**
 * 오늘(KST) 'YYYY-MM-DD'. 앱이 다시 앞으로 올 때와 자정에 새로 계산한다.
 * "오늘" 문서를 구독하는 화면은 이 값을 effect 의존성에 넣어 새 날의 문서로 갈아탄다.
 */
export function useTodayKST(): string {
  return useClock(getTodayKST, msUntilNextKSTMidnight);
}

const hourNow = () => Number(toKSTTime(new Date()).slice(0, 2));
const msUntilNextHour = () => HOUR_MS - (Date.now() % HOUR_MS);

const MINUTE_MS = 60_000;
const minuteNow = () => Math.floor(Date.now() / MINUTE_MS);
const msUntilNextMinute = () => MINUTE_MS - (Date.now() % MINUTE_MS);

/** 1분마다 바뀌는 수. 남은 시간처럼 분 단위로 다시 그릴 화면이 쓴다. */
export function useMinute(): number {
  return useClock(minuteNow, msUntilNextMinute);
}

/** 지금 몇 시인지(KST, 0~23). 정각마다 새로 계산한다. */
export function useHourKST(): number {
  return useClock(hourNow, msUntilNextHour);
}
