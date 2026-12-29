 
// 단위/통합 공통 셋업

// 통합 테스트 모드 — 환경변수로 분기
if (process.env.FIRESTORE_EMULATOR_HOST) {
  process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= 'localhost:9199';
  process.env.GCLOUD_PROJECT ??= 'demo-coupleapp';
}

// expo-haptics 자동 모킹 (단위 테스트에서 노이즈 제거)
jest.mock('expo-haptics', () => ({
  selectionAsync:   jest.fn(),
  notificationAsync: jest.fn(),
  impactAsync:      jest.fn(),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  ImpactFeedbackStyle:      { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
}));

// 인터넷은 늘 연결된 것으로 둔다. 끊김을 보는 화면 테스트는 test-utils/mocks 의 것을 쓴다.
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn((tell: (state: { isInternetReachable: boolean }) => void) => { tell({ isInternetReachable: true }); return () => {}; }),
}));

// expo-notifications 기본 모킹: 권한이 있고, 예약한 것은 메모리에 남는다
jest.mock('expo-notifications', () => {
  const scheduled = new Map<string, { identifier: string; content: object; trigger: object }>();
  return {
    setNotificationHandler: jest.fn(),
    getPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true, canAskAgain: true })),
    requestPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true, canAskAgain: true })),
    scheduleNotificationAsync: jest.fn(async (request: { identifier?: string; content: object; trigger: object }) => {
      const identifier = request.identifier ?? `mock-${scheduled.size}`;
      scheduled.set(identifier, { ...request, identifier });
      return identifier;
    }),
    cancelScheduledNotificationAsync: jest.fn(async (id: string) => { scheduled.delete(id); }),
    cancelAllScheduledNotificationsAsync: jest.fn(async () => { scheduled.clear(); }),
    getAllScheduledNotificationsAsync: jest.fn(async () => [...scheduled.values()]),
    getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[MOCK]' })),
    addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
    useLastNotificationResponse: jest.fn(() => null),
    clearLastNotificationResponse: jest.fn(),
    setNotificationChannelAsync: jest.fn(async () => null),
    AndroidImportance: { HIGH: 6 },
    DEFAULT_ACTION_IDENTIFIER: 'default',
    SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
  };
});

// AsyncStorage in-memory
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: (() => {
    const store = new Map<string, string>();
    return {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => { store.set(k, v); }),
      removeItem: jest.fn(async (k: string) => { store.delete(k); }),
      clear: jest.fn(async () => { store.clear(); }),
    };
  })(),
}));
