// 알림은 모두 이 휴대폰이 스스로 거는 로컬 알림이다. 원격 푸시는 쓰지 않는다(ADR-038).
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface PlannedReminder { id: string; at: Date; title: string; body: string; url: string }

const signOf = (plan: PlannedReminder) => [plan.at.toISOString(), plan.title, plan.body].join('|');

async function match(prefix: string, plans: PlannedReminder[]): Promise<void> {
  const wanted = new Map(plans.map(plan => [plan.id, plan]));
  for (const { identifier, content } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!identifier.startsWith(prefix)) continue;
    const plan = wanted.get(identifier);
    if (!plan) await Notifications.cancelScheduledNotificationAsync(identifier);
    else if (content.data?.sign === signOf(plan)) wanted.delete(identifier);
  }
  if (wanted.size === 0 || !(await Notifications.getPermissionsAsync()).granted) return;
  // 같은 ID 로 예약하면 앞의 예약을 대신한다.
  for (const plan of wanted.values()) {
    await Notifications.scheduleNotificationAsync({
      identifier: plan.id,
      content: { title: plan.title, body: plan.body, data: { url: plan.url, sign: signOf(plan) } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: plan.at },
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
