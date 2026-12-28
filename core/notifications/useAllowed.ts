import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

export interface NotificationsAllowed {
  /** 이 휴대폰에서 알림이 켜져 있는지. 아직 모르면 null */
  allowed: boolean | null;
  /** 거절한 적이 있어 앱이 다시 물을 수 없다. 기기 설정에서만 켤 수 있다. */
  blocked: boolean;
  /** 처음 켤 때 한 번만 시스템에 묻는다. 켜졌는지 돌려준다. */
  ask: () => Promise<boolean>;
}

export function useNotificationsAllowed(): NotificationsAllowed {
  const [state, setState] = useState<{ granted: boolean; canAskAgain: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    const check = () => { Notifications.getPermissionsAsync().then(({ granted, canAskAgain }) => { if (alive) setState({ granted, canAskAgain }); }).catch(() => {}); };
    check();
    // 설정에서 켜고 돌아왔을 때
    const sub = AppState.addEventListener('change', next => { if (next === 'active') check(); });
    return () => { alive = false; sub.remove(); };
  }, []);

  const ask = useCallback(async () => {
    let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && canAskAgain) ({ granted, canAskAgain } = await Notifications.requestPermissionsAsync());
    setState({ granted, canAskAgain });
    return granted;
  }, []);

  return { allowed: state && state.granted, blocked: state !== null && !state.granted && !state.canAskAgain, ask };
}
