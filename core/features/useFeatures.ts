import { useMemo } from 'react';

import { useLive } from '../firestore-hooks/useLive';
import { useAuthStore } from '../stores/auth.store';
import { subscribeFeatureSettings } from './index';

export interface Features {
  /** 꺼 둔 기능만 false. 한 번도 고르지 않은 기능은 켜진 것으로 본다. */
  isOn: (featureId: string) => boolean;
  /** 고른 값을 읽었는지. 읽지 못했으면 모두 켜진 것으로 보고 true. */
  ready: boolean;
}

/** 우리 커플이 쓰는 기능 */
export function useFeatures(): Features {
  const coupleId = useAuthStore(s => s.coupleId);
  const { data, failed } = useLive<Record<string, boolean>>(coupleId && `features:${coupleId}`, (next, fail) => subscribeFeatureSettings(coupleId!, next, fail));
  return useMemo(() => ({ isOn: id => data?.[id] !== false, ready: data !== undefined || failed }), [data, failed]);
}
