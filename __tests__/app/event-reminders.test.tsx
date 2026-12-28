import '../../test-utils/mocks';

import { act, render, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';

import { EventReminders } from '../../components/EventReminders';
import { useAuthStore } from '../../core/stores/auth.store';
import { comeBack, resetApp, restoreApp, router, seed, setClock, setSegments } from '../../test-utils/app';

const mocked = Notifications as jest.Mocked<typeof Notifications>;
const scheduled = async () => (await mocked.getAllScheduledNotificationsAsync()).map(n => n.identifier).sort();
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
    await render(<EventReminders />);
    await waitFor(async () => expect(await scheduled()).toEqual(['event:e1:dayBefore', 'event:e1:hourBefore']));
    await act(async () => { useAuthStore.setState({ coupleId: null }); });
    await waitFor(async () => expect(await scheduled()).toEqual([]));
  });

  it('설정에서 알림을 켜고 돌아오면 그때 예약한다', async () => {
    mocked.getPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
    await render(<EventReminders />);
    await waitFor(() => expect(mocked.getPermissionsAsync).toHaveBeenCalled());
    expect(await scheduled()).toEqual([]);
    await comeBack();
    await waitFor(async () => expect(await scheduled()).toHaveLength(2));
  });
});

describe('알림을 눌러 들어오기 (calendar BR-14)', () => {
  it('앱이 꺼져 있었으면 첫 화면이 정해진 뒤에 그 일정을 연다', async () => {
    setSegments([]);
    tapNotification('/event/e1');
    const view = await render(<EventReminders />);
    expect(router.push).not.toHaveBeenCalled();
    setSegments(['(tabs)']);
    await view.rerender(<EventReminders />);
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/event/e1');
    expect(mocked.clearLastNotificationResponse).toHaveBeenCalledTimes(1);
  });

  it('쓰던 중이면 바로 열고, 연결이 없으면 열지 않는다', async () => {
    useAuthStore.setState({ coupleId: null });
    setSegments(['(auth)', 'couple-connect']);
    tapNotification('/event/e1');
    const view = await render(<EventReminders />);
    expect(router.push).not.toHaveBeenCalled();
    setSegments(['(tabs)']);
    await act(async () => { useAuthStore.setState({ coupleId: 'c1' }); });
    await view.rerender(<EventReminders />);
    expect(router.push).toHaveBeenCalledWith('/event/e1');
  });
});
