import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * 이 휴대폰에서 알림이 켜져 있는지. 아직 모르면 null.
 * ask 는 처음 켤 때 한 번만 시스템에 묻는다. 거절한 뒤에는 앱이 다시 물을 수 없어 설정에서 켜야 한다.
 */
export function useNotificationsAllowed(): { allowed: boolean | null; ask: () => Promise<boolean> } {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    const check = () => { Notifications.getPermissionsAsync().then(({ granted }) => { if (alive) setAllowed(granted); }).catch(() => {}); };
    check();
    // 설정에서 켜고 돌아왔을 때
    const sub = AppState.addEventListener('change', state => { if (state === 'active') check(); });
    return () => { alive = false; sub.remove(); };
  }, []);

  const ask = useCallback(async () => {
    let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
    setAllowed(granted);
    return granted;
  }, []);

  return { allowed, ask };
}
