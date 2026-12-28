import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** 앱이 다시 앞으로 올 때마다 하나씩 커지는 수. 설정을 바꾸고 돌아온 뒤 다시 맞출 일에 쓴다. */
export function useWoke(): number {
  const [times, setTimes] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state === 'active') setTimes(n => n + 1); });
    return () => sub.remove();
  }, []);
  return times;
}
