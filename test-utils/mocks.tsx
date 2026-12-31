/**
 * 화면 테스트가 함께 쓰는 가짜 모듈. 화면 코드보다 먼저 걸려야 하므로 테스트 파일에서
 *   import '../../test-utils/mocks';
 * 처럼 이름 없이 불러온다(이름 없는 import 는 정렬 규칙에서도 맨 앞에 남는다).
 */
import 'react-native-gesture-handler/jestSetup';

import type { ReactNode } from 'react';

export const mockNet = { online: true, listeners: new Set<(s: unknown) => void>() };
/** 화면을 떠나려 할 때 막는 것: 막고 있는지와, 막혔을 때 부르는 것 */
export const mockLeave = { blocked: false, tell: (_event: { data: { action: unknown } }) => {}, dispatch: jest.fn() };
/** 날짜·시간 선택기가 떠 있을 때 고르는 것. 선택기는 기기 시간대의 Date 를 돌려준다. */
export const mockPickers = new Map<string, { value: Date; pick: (date: Date) => void }>();
/** 화면이 다시 보일 때 부르는 것(useFocusEffect). 테스트에서는 refocus() 가 부른다. */
export const mockFocus = new Set<() => void>();
/** 이 화면 위에 다른 화면이 떠 있는지. 가려진 동안에는 useFocusEffect 가 부르지 않는다. */
export const mockCover = { on: false };
/** 탭들과 그 위에 차례로 쌓인 화면의 이름. 테스트에서는 setPath() 가 정한다. */
export const mockStack = { names: ['(tabs)'] };
/** 탭 막대가 탭 단추에 넘기는 것 */
export const mockTab = { onPress: jest.fn(), onLongPress: jest.fn() };

jest.mock('firebase/firestore', () => require('../__mocks__/firebase'));
jest.mock('firebase/firestore/lite', () => require('../__mocks__/firebaseLite'));
jest.mock('firebase/storage', () => ({ deleteObject: jest.fn(), ref: jest.fn(), getDownloadURL: jest.fn(), uploadBytes: jest.fn() }));
jest.mock('../core/config/firebase', () => ({ db: {}, auth: {}, storage: {} }));
jest.mock('react-native/Libraries/Settings/Settings', () => ({ __esModule: true, default: { get: () => undefined } }));
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), wrap: (view: unknown) => view, captureException: jest.fn(), reactNavigationIntegration: () => ({ registerNavigationContainer: jest.fn() }) }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), setOptions: jest.fn(), hideAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn(async (uri: string) => ({ uri, base64: 'QUJD', width: 4, height: 3 })) }));
jest.mock('@react-native-community/netinfo', () => ({
  configure: () => {},
  addEventListener: (tell: (s: unknown) => void) => { mockNet.listeners.add(tell); tell({ isInternetReachable: mockNet.online }); return () => mockNet.listeners.delete(tell); },
}));
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  const { Text, View } = require('react-native');
  const Tabs = ({ children, screenOptions }: { children: ReactNode; screenOptions: { tabBarStyle: object } }) => <View testID="tab-bar" style={screenOptions.tabBarStyle}>{children}</View>;
  Tabs.Screen = function Screen({ options }: { options: { tabBarAccessibilityLabel: string; tabBarButton: (p: object) => ReactNode; tabBarIcon: (p: object) => ReactNode } }) {
    return <View>{options.tabBarButton({ children: options.tabBarIcon({ color: 'black' }), accessibilityLabel: options.tabBarAccessibilityLabel, ...mockTab })}</View>;
  };
  // 묶음의 guard 가 켜진 화면의 이름만 그린다
  const Stack = ({ children }: { children: ReactNode }) => <View>{children}</View>;
  Stack.Protected = function Protected({ guard, children }: { guard: boolean; children: ReactNode }) { return guard ? <>{children}</> : null; };
  Stack.Screen = function Screen({ name }: { name: string }) { return <Text>{`화면 ${name}`}</Text>; };
  return {
    Tabs, Stack,
    router: { push: jest.fn(), back: jest.fn(), navigate: jest.fn(), replace: jest.fn(), dismiss: jest.fn(), canGoBack: jest.fn(() => true) },
    useNavigation: () => ({ dispatch: mockLeave.dispatch, getParent: () => ({ getState: () => ({ routes: mockStack.names.map(name => ({ name })) }) }) }),
    useNavigationContainerRef: () => null,
    useFocusEffect: (effect: () => void) => {
      useEffect(() => (mockCover.on ? undefined : effect()), [effect]);
      useEffect(() => { mockFocus.add(effect); return () => { mockFocus.delete(effect); }; }, [effect]);
    },
    useIsFocused: () => !mockCover.on,
    useLocalSearchParams: jest.fn(() => ({})),
    usePathname: jest.fn(() => '/'),
    useSegments: jest.fn(() => ['(tabs)']),
  };
});
jest.mock('expo-router/react-navigation', () => ({
  usePreventRemove: (blocked: boolean, tell: typeof mockLeave.tell) => { mockLeave.blocked = blocked; mockLeave.tell = tell; },
  useNavigationState: (pick: (tabs: { index: number; routes: { name: string }[] }) => unknown) => pick({ index: 0, routes: [{ name: 'index' }] }),
}));
jest.mock('@react-native-community/datetimepicker', () => {
  const { useEffect } = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: function Picker({ testID, value, onValueChange }: { testID: string; value: Date; onValueChange: (e: object, date: Date) => void }) {
      mockPickers.set(testID, { value, pick: date => onValueChange({}, date) });
      useEffect(() => () => { mockPickers.delete(testID); }, [testID]);
      return <View testID={testID} />;
    },
  };
});
// 밀어서 나오는 버튼을 늘 펼쳐 둔다
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: ({ children, renderRightActions }: { children: ReactNode; renderRightActions?: () => ReactNode }) => <View>{children}{renderRightActions?.()}</View> };
});
