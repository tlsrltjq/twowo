import '../../test-utils/mocks';

import { act, render, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { Reminders } from '../../components/Reminders';
import { useAuthStore } from '../../core/stores/auth.store';
import { useDeviceStore } from '../../core/stores/device.store';
import { comeBack, resetApp, restoreApp, router, seed, setClock, setSegments, settle } from '../../test-utils/app';

const mocked = Notifications as jest.Mocked<typeof Notifications>;
const scheduled = async () => { await settle(); return (await mocked.getAllScheduledNotificationsAsync()).map(n => n.identifier).sort(); };
/** 알림을 누르고 앱에 들어온 것처럼 한다 */
const tapNotification = (url: string) => {
  mocked.useLastNotificationResponse.mockReturnValue({
    actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER, notification: { request: { content: { data: { url } } } },
  } as never);
};

beforeEach(async () => {
  setClock('2026-12-28 12:00');
  resetApp();
  mocked.useLastNotificationResponse.mockReturnValue(null);
  await mocked.cancelAllScheduledNotificationsAsync();
  seed('calendarEvents/e1', {
    coupleId: 'c1', type: 'date', title: '저녁 먹기', date: new Date('2026-12-30T00:00:00Z'), time: '19:00', reminders: ['dayBefore', 'hourBefore'], photoIds: [], createdBy: 'u2', createdAt: new Date('2026-12-20T00:00:00Z'),
  });
});
afterEach(restoreApp);

describe('일정 알림 예약 (calendar BR-14)', () => {
  it('상대가 만든 일정도 이 휴대폰에 예약하고, 연결이 끊기면 지운다', async () => {
    await render(<Reminders />);
    expect(await scheduled()).toEqual(['event:e1:dayBefore', 'event:e1:hourBefore']);
    await act(async () => { useAuthStore.setState({ coupleId: null }); });
    expect(await scheduled()).toEqual([]);
  });

  it('[BR-ST3] 이 휴대폰에서 일정 알림을 끄면 예약을 지우고, 시각을 바꾸면 그 시각으로 다시 건다', async () => {
    await render(<Reminders />);
    expect(await scheduled()).toHaveLength(2);
    await act(async () => { useDeviceStore.setState({ eventReminder: { on: false, at: '21:00' } }); });
    expect(await scheduled()).toEqual([]);
    await act(async () => { useDeviceStore.setState({ eventReminder: { on: true, at: '08:30' } }); });
    expect(await scheduled()).toHaveLength(2);
    const dayBefore = (await mocked.getAllScheduledNotificationsAsync()).find(n => n.identifier === 'event:e1:dayBefore')!;
    expect((dayBefore.trigger as unknown as { date: Date }).date).toEqual(new Date('2026-12-29T08:30:00+09:00'));
  });

  it('Android 에서는 휴대폰 설정에 "일정"으로 보이는 묶음에 넣는다. iPhone 에는 묶음이 없다', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    await render(<Reminders />);
    expect(await scheduled()).toHaveLength(2);
    expect(mocked.setNotificationChannelAsync).toHaveBeenCalledWith('event', expect.objectContaining({ name: '일정' }));
    expect(mocked.scheduleNotificationAsync.mock.calls.at(-1)![0].trigger).toMatchObject({ channelId: 'event' });
    os.restore();
    await act(async () => { useDeviceStore.setState({ eventReminder: { on: true, at: '08:30' } }); });
    expect(mocked.setNotificationChannelAsync).toHaveBeenCalledTimes(1);
    expect(mocked.scheduleNotificationAsync.mock.calls.at(-1)![0].trigger).not.toHaveProperty('channelId');
  });

  it('[BR-ST4] 연결이 끊기면 오늘 할 것 알림도 지운다', async () => {
    await mocked.scheduleNotificationAsync({ identifier: 'todo:2026-12-29', content: {}, trigger: null });
    await render(<Reminders />);
    expect(await scheduled()).toHaveLength(3);
    await act(async () => { useAuthStore.setState({ coupleId: null }); });
    expect(await scheduled()).toEqual([]);
  });

  it('설정에서 알림을 켜고 돌아오면 그때 예약한다', async () => {
    mocked.getPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
    await render(<Reminders />);
    await waitFor(() => expect(mocked.getPermissionsAsync).toHaveBeenCalled());
    expect(await scheduled()).toEqual([]);
    await comeBack();
    expect(await scheduled()).toHaveLength(2);
  });
});

describe('알림을 눌러 들어오기 (calendar BR-14)', () => {
  it('앱이 꺼져 있었으면 첫 화면이 정해진 뒤에 그 일정을 연다', async () => {
    setSegments([]);
    tapNotification('/event/e1');
    const view = await render(<Reminders />);
    expect(router.push).not.toHaveBeenCalled();
    setSegments(['(tabs)']);
    await view.rerender(<Reminders />);
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/event/e1');
    expect(mocked.clearLastNotificationResponse).toHaveBeenCalledTimes(1);
  });

  it('[BR-ST4] 오늘 할 것 알림을 누르면 오늘 탭으로 간다', async () => {
    tapNotification('/');
    await render(<Reminders />);
    expect(router.navigate).toHaveBeenCalledWith('/(tabs)');
  });

  it('쓰던 중이면 바로 열고, 연결이 없으면 열지 않는다', async () => {
    useAuthStore.setState({ coupleId: null });
    setSegments(['(auth)', 'couple-connect']);
    tapNotification('/event/e1');
    const view = await render(<Reminders />);
    expect(router.push).not.toHaveBeenCalled();
    setSegments(['(tabs)']);
    await act(async () => { useAuthStore.setState({ coupleId: 'c1' }); });
    await view.rerender(<Reminders />);
    expect(router.push).toHaveBeenCalledWith('/event/e1');
  });
});
