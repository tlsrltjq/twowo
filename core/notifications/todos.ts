// 오늘 할 것 알림. 하루에 한 번, 고른 시각에.
import { addDaysYMD, kstMoment, toKSTYMD } from '../utils/date';
import type { PlannedReminder } from './index';

export const TODO_PREFIX = 'todo:';
/** 며칠치를 미리 걸어 둘지. 이만큼 앱을 열지 않으면 더 알리지 않는다. */
const DAYS = 14;

/**
 * 오늘부터 며칠 동안의 알림. leftToday 가 false 면 오늘 것은 걸지 않는다.
 * 앞으로의 날에 무엇이 남을지는 미리 알 수 없다. 그날 앱을 열면 그때 다시 맞춘다.
 */
export function planTodoReminders(at: string, now: Date, leftToday: boolean): PlannedReminder[] {
  const today = toKSTYMD(now);
  return Array.from({ length: DAYS }, (_, i) => addDaysYMD(today, i))
    .filter(day => day !== today || leftToday)
    .map(day => ({ id: `${TODO_PREFIX}${day}`, at: kstMoment(day, at), title: '오늘 할 것', body: '아직 남은 게 있어요. 잠깐 들러 볼까요?', url: '/' }))
    .filter(plan => plan.at > now);
}
