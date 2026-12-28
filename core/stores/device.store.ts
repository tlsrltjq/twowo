import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { AccentId } from '../../design-system/themes';

/** 화면 모드. system 은 기기 설정을 따라간다. */
export type ThemeMode = 'system' | 'light' | 'dark';

/** 이 휴대폰에서 알릴지와 그 시각(KST 'HH:mm') */
export interface ReminderSetting { on: boolean; at: string }

/** 이 휴대폰에만 두는 설정. 상대와 나누지 않는다. */
export interface DeviceState {
  accentId: AccentId;
  mode: ThemeMode;
  /** 알림을 고른 일정을 이 휴대폰에서도 알릴지. 시각은 전날 알림에만 쓴다. */
  eventReminder: ReminderSetting;
  /** 오늘 할 것이 남았는지 하루 한 번 알릴지 */
  todoReminder: ReminderSetting;
  /** 저장해 둔 것을 다 읽었는지. 읽기 전에 그리면 다른 밝기와 색이 한 번 비친다. 읽지 못했어도 켜진다. */
  ready: boolean;
}

/**
 * v1: 기본 포인트 색을 로즈에서 코랄 오렌지로 바꾸며, 예전 기본값(rose)을 그대로 쓰던 저장값만 옮긴다.
 * v2: 어두운 화면 스위치를 화면 모드로 바꾼다. 쓰던 밝기는 그대로 두고, 새로 까는 사람만 기기 설정을 따라간다.
 */
export function migrateDevice(persisted: unknown, version: number): Partial<DeviceState> {
  const { isDark, ...state } = (persisted ?? {}) as Partial<DeviceState> & { isDark?: boolean };
  return {
    ...state,
    ...(version < 1 && state.accentId === 'rose' ? { accentId: 'orange' as const } : {}),
    ...(version < 2 && isDark !== undefined ? { mode: isDark ? 'dark' as const : 'light' as const } : {}),
  };
}

export const useDeviceStore = create<DeviceState>()(
  persist(
    (): DeviceState => ({
      accentId: 'orange', mode: 'system',
      eventReminder: { on: true, at: '21:00' },
      todoReminder: { on: false, at: '20:00' },
      ready: false,
    }),
    {
      name: 'theme-settings', // 첫 이름을 그대로 쓴다. 바꾸면 고른 색을 잃는다.
      storage: createJSONStorage(() => AsyncStorage),
      version: 2,
      migrate: (persisted, version) => migrateDevice(persisted, version) as DeviceState,
      partialize: ({ ready: _ready, ...saved }) => saved,
      onRehydrateStorage: () => () => { useDeviceStore.setState({ ready: true }); },
    },
  ),
);

/** 지금 어두운 화면인지 */
export function useIsDark(): boolean {
  const mode = useDeviceStore(s => s.mode);
  const phone = useColorScheme();
  return (mode === 'system' ? phone : mode) === 'dark';
}
