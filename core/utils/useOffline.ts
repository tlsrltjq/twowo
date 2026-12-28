import NetInfo from '@react-native-community/netinfo';
import { useEffect, useRef, useState } from 'react';

/** 인터넷이 끊겼는지. 아직 모르면 연결된 것으로 본다. */
export function useOffline(): boolean {
  const [offline, setOffline] = useState(false);
  useEffect(() => NetInfo.addEventListener(state => {
    if (state.isInternetReachable !== null) setOffline(state.isInternetReachable === false);
  }), []);
  return offline;
}

/** 끊겼던 인터넷이 돌아온 순간에 부른다. 끊긴 동안 읽지 못한 것을 다시 읽을 때 쓴다. */
export function useBackOnline(work: () => void): void {
  const offline = useOffline();
  const was = useRef(false);
  const latest = useRef(work);
  latest.current = work;
  useEffect(() => {
    if (was.current && !offline) latest.current();
    was.current = offline;
  }, [offline]);
}
