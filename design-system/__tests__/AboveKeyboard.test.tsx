import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, Platform, StyleSheet, Text } from 'react-native';

import { AboveKeyboard } from '../AboveKeyboard';

const WINDOW = 900;
let listeners: Record<string, ((event: object) => void)[]>;
beforeEach(() => {
  listeners = {};
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => { (listeners[name] ??= []).push(listener as never); return { remove: jest.fn() } as never; });
});
afterEach(() => { jest.restoreAllMocks(); });

/** 자판이 움직여, 보이는 화면이 위에서 screenY 까지 남은 것으로 친다 */
const keyboard = (name: string, screenY: number) => act(async () => { listeners[name]!.forEach(tell => tell({ duration: 0, easing: 'keyboard', endCoordinates: { screenX: 0, screenY, width: 400, height: WINDOW - screenY } })); });
const frame = () => screen.getByText('안쪽').parent!;
const room = () => StyleSheet.flatten(frame().props.style).paddingBottom;

async function open(offset?: number) {
  await render(<AboveKeyboard {...(offset !== undefined && { offset })}><Text>안쪽</Text></AboveKeyboard>);
  await fireEvent(frame(), 'layout', { persist: () => {}, nativeEvent: { layout: { x: 0, y: 0, width: 400, height: WINDOW } } });
}

describe('자판 위로 올리는 틀', () => {
  it('[regression] Android 에서 자판이 내려가면 아래를 비워 두지 않는다', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await open();
    await keyboard('keyboardDidShow', 560);
    expect(room()).toBe(340);
    // 자판이 내려간 뒤 Android 가 알려 주는 높이에는 위아래 시스템 막대가 빠져 있다
    await keyboard('keyboardDidHide', 850);
    expect(room()).toBe(0);
  });

  it('iOS 에서도 자판만큼 비우고, 모달이 창보다 낮은 만큼은 더 올린다', async () => {
    await open(40);
    await keyboard('keyboardWillShow', 560);
    expect(room()).toBe(380);
    await keyboard('keyboardWillHide', WINDOW);
    expect(room()).toBe(0);
  });
});
