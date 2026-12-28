import { timeLeft } from './timeLeft';

const now = Date.parse('2026-12-28T00:00:00Z');
const after = (minutes: number, seconds = 0) => new Date(now + minutes * 60_000 + seconds * 1000);

describe('[BR-SU3] 초대 코드의 남은 시간', () => {
  it.each([
    [24 * 60, '24시간 남았어요', false],
    [23 * 60 + 5, '23시간 5분 남았어요', false],
    [60, '1시간 남았어요', false],
    [59, '59분 남았어요', true],
    [1, '1분 남았어요', true],
  ])('%d분: %s', (minutes, text, soon) => {
    expect(timeLeft(after(minutes), now)).toEqual({ text, soon });
  });

  it('1분이 안 남아도 0분이라고 하지 않고, 지나면 없다', () => {
    expect(timeLeft(after(0, 20), now)).toEqual({ text: '1분 남았어요', soon: true });
    expect(timeLeft(after(0), now)).toBeNull();
    expect(timeLeft(after(-5), now)).toBeNull();
  });
});
