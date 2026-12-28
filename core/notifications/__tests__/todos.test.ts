import { planTodoReminders } from '../todos';

const at = (kst: string) => new Date(`${kst.replace(' ', 'T')}:00+09:00`);

describe('[BR-ST4] 오늘 할 것 알림 계획', () => {
  it('고른 시각에 하루 한 번씩 두 주치를 건다', () => {
    const plans = planTodoReminders('20:00', at('2026-12-28 12:00'), true);
    expect(plans).toHaveLength(14);
    expect(plans[0]).toEqual({ id: 'todo:2026-12-28', at: at('2026-12-28 20:00'), title: '오늘 할 것', body: '아직 남은 게 있어요. 잠깐 들러 볼까요?', url: '/' });
    expect(plans.at(-1)!.id).toBe('todo:2027-01-10');
  });

  it('오늘 할 것을 다 했거나 시각이 지났으면 내일부터 건다', () => {
    expect(planTodoReminders('20:00', at('2026-12-28 12:00'), false)[0]!.id).toBe('todo:2026-12-29');
    expect(planTodoReminders('20:00', at('2026-12-28 20:00'), true)[0]!.id).toBe('todo:2026-12-29');
  });
});
