// 알림은 모두 이 휴대폰이 스스로 거는 로컬 알림이다. 원격 푸시는 쓰지 않는다(ADR-038).
import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * 2026-12-29 전의 앱은 푸시 토큰을 등록했다. 그 표시는 앱을 지워도 키체인에 남고, 남아 있으면 알림 부품이 토큰을 새로 만들어 Expo 서버로 보낸다.
 * 부품의 끄는 함수(setAutoServerRegistrationEnabledAsync)는 null 을 넘기는데 iOS 쪽이 받지 않아서 직접 비운다.
 */
requireOptionalNativeModule<{ setRegistrationInfoAsync?: (info: string) => Promise<void> }>('NotificationsServerRegistrationModule')
  ?.setRegistrationInfoAsync?.('{}')?.catch(() => {});

export interface PlannedReminder {
  id: string; at: Date; title: string; body: string; url: string;
  /** 때가 지났다. 아직 울리지 않고 남아 있으면 그대로 두고, 새로 걸지는 않는다. */
  due?: boolean;
}

const signOf = (plan: PlannedReminder) => [plan.at.toISOString(), plan.title, plan.body].join('|');

/** Android 의 알림 묶음. 휴대폰 설정에 이 이름으로 나오고 묶음마다 따로 끌 수 있다. 만들지 않으면 "Miscellaneous"로 나온다. */
const CHANNEL_NAME: Record<string, string> = { event: '일정', todo: '오늘 할 것' };

/** ID 의 앞글자(`event:`)와 짝이 되는 묶음을 만들고 그 이름을 돌려준다. iOS 에는 묶음이 없다. */
async function channelOf(prefix: string): Promise<{ channelId?: string }> {
  if (Platform.OS !== 'android') return {};
  const channelId = prefix.replace(':', '');
  await Notifications.setNotificationChannelAsync(channelId, { name: CHANNEL_NAME[channelId] ?? channelId, importance: Notifications.AndroidImportance.HIGH });
  return { channelId };
}

async function match(prefix: string, plans: PlannedReminder[]): Promise<void> {
  const wanted = new Map(plans.map(plan => [plan.id, plan]));
  for (const { identifier, content } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!identifier.startsWith(prefix)) continue;
    const plan = wanted.get(identifier);
    if (plan && content.data?.sign === signOf(plan)) wanted.delete(identifier);
    else if (!plan || plan.due) await Notifications.cancelScheduledNotificationAsync(identifier);
  }
  const fresh = [...wanted.values()].filter(plan => !plan.due);
  if (fresh.length === 0 || !(await Notifications.getPermissionsAsync()).granted) return;
  const channel = await channelOf(prefix);
  // 같은 ID 로 예약하면 앞의 예약을 대신한다.
  for (const plan of fresh) {
    await Notifications.scheduleNotificationAsync({
      identifier: plan.id,
      content: { title: plan.title, body: plan.body, data: { url: plan.url, sign: signOf(plan) } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: plan.at, ...channel },
    });
  }
}

let queue: Promise<void> = Promise.resolve();

/**
 * 이 휴대폰의 예약 가운데 prefix 로 시작하는 것을 plans 와 같게 만든다.
 * 그대로인 것은 두고 바뀐 것만 다시 건다. 잇달아 불러도 차례로 한다.
 */
export function syncReminders(prefix: string, plans: PlannedReminder[]): Promise<void> {
  const work = queue.then(() => match(prefix, plans));
  queue = work.catch(() => {});
  return work;
}
