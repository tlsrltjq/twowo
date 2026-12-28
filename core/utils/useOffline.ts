import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

/** 인터넷이 끊겼는지. 아직 모르면 연결된 것으로 본다. */
export function useOffline(): boolean {
  const [offline, setOffline] = useState(false);
  useEffect(() => NetInfo.addEventListener(state => {
    if (state.isInternetReachable !== null) setOffline(state.isInternetReachable === false);
  }), []);
  return offline;
}
