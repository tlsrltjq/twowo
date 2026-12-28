import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

/**
 * 저장이 끝나면 화면을 닫는 함수. 저장하는 사이 밀어서 나갔으면 아무것도 하지 않는다.
 * 끝난 자리에서 바로 router.back() 을 부르면, 이미 나간 사람에게서 그 앞의 화면까지 닫는다.
 */
export function useCloseWhenDone(): () => void {
  const [done, setDone] = useState(false);
  useEffect(() => { if (done) router.back(); }, [done]);
  return useCallback(() => setDone(true), []);
}
