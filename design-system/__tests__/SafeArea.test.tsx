import { render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { SafeArea } from '../SafeArea';

const mockInsets = { top: 24, right: 0, bottom: 48, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  // iOS 가 쓰는 원래 부품은 받은 것을 그대로 보여 주는 빈 틀로 둔다
  SafeAreaView: ({ edges, ...rest }: { edges: string[] }) => { const { View } = jest.requireActual('react-native'); return <View {...rest} accessibilityLabel={edges.join(' ')} />; },
  useSafeAreaInsets: () => mockInsets,
}));

const area = () => screen.getByTestId('area').props;
const padding = () => { const { paddingTop, paddingBottom } = StyleSheet.flatten(area().style); return [paddingTop, paddingBottom]; };

afterEach(() => { jest.restoreAllMocks(); });

describe('화면의 맨 바깥', () => {
  it('[regression] Android 는 처음 그릴 때부터 시계의 자리를 비운다. 나중에 비우면 머리말이 시계와 겹쳤다가 내려온다', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const view = await render(<SafeArea testID="area" edges={['top']} style={{ flex: 1 }} />);
    expect(padding()).toEqual([24, 0]);
    expect(StyleSheet.flatten(area().style).flex).toBe(1);
    await view.rerender(<SafeArea testID="area" />);
    expect(padding()).toEqual([24, 48]);
  });

  it('iOS 는 원래 부품에 맡긴다', async () => {
    const view = await render(<SafeArea testID="area" edges={['top']} />);
    expect(area().accessibilityLabel).toBe('top');
    await view.rerender(<SafeArea testID="area" />);
    expect(area().accessibilityLabel).toBe('top right bottom left');
  });
});
