import { bandAt, doneText, pickTodos, TodoInput } from '../todo';

const NOBODY = { me: false, partner: false };
const ME = { me: true, partner: false };
const THEM = { me: false, partner: true };
const input = (more: Partial<TodoInput> = {}): TodoInput => ({
  hour: 21, partnerName: '지우', isOn: () => true, vote: null, unreadCompliments: 0, hasSince: true, hasCover: true,
  gratitude: NOBODY, morning: NOBODY, night: NOBODY, mood: NOBODY, meals: { breakfast: NOBODY, lunch: NOBODY, snack: NOBODY, dinner: NOBODY }, ...more,
});
const ids = (more?: Partial<TodoInput>) => pickTodos(input(more)).map(t => t.id);

it('[BR-TD1] 5·11·17시에 시간대가 바뀌고, 자정부터 5시까지는 밤이 이어진다', () => {
  expect([0, 4, 5, 10, 11, 16, 17, 23].map(bandAt)).toEqual(['late', 'late', 'morning', 'morning', 'day', 'day', 'evening', 'evening']);
});

it('[BR-TD1] 시간대마다 정해진 것이 세 개까지 나온다', () => {
  expect(ids({ hour: 8 })).toEqual(['morning', 'mood', 'breakfast']);
  expect(ids({ hour: 12 })).toEqual(['lunch', 'mood', 'snack']);
  expect(ids({ hour: 21 })).toEqual(['dinner', 'gratitude', 'night']);
  expect(ids({ hour: 2 })).toEqual(['night']);
});

describe('[BR-TD2] 순서', () => {
  it('내 차례 → 상대가 먼저 한 것 → 둘 다 안 한 것 순서로, 세 개가 넘으면 뒤가 빠진다', () => {
    expect(ids({ hour: 8, mood: THEM })).toEqual(['mood', 'morning', 'breakfast']);
    expect(ids({ vote: THEM, gratitude: THEM, unreadCompliments: 2, night: THEM })).toEqual(['vote', 'gratitude', 'compliment']);
    expect(ids({ gratitude: THEM, night: THEM })).toEqual(['gratitude', 'night', 'dinner']);
  });
  it('내 차례인 것만 코랄로 표시한다', () => {
    expect(pickTodos(input({ gratitude: THEM, night: THEM })).map(t => t.mine)).toEqual([true, false, false]);
  });
  it('상대가 먼저 적은 고마움은 낮에도 나온다', () => {
    expect(ids({ hour: 12, gratitude: THEM })[0]).toBe('gratitude');
  });
  it('투표는 상대만 골랐을 때만 내 차례다', () => {
    expect(ids({ vote: NOBODY })).not.toContain('vote');
    expect(ids({ vote: { me: true, partner: true } })).not.toContain('vote');
    expect(ids({ vote: ME })).not.toContain('vote');
  });
  it('자리가 남을 때만 사귄 날과 커버로 채운다', () => {
    expect(ids({ hasSince: false, hasCover: false })).toEqual(['dinner', 'gratitude', 'night']);
    expect(ids({ hour: 2, hasSince: false, hasCover: false })).toEqual(['night', 'since', 'cover']);
  });
});

it('[BR-TD3] 끝낸 것과 꺼 둔 기능은 나오지 않는다', () => {
  expect(ids({ gratitude: ME, meals: { breakfast: NOBODY, lunch: NOBODY, snack: NOBODY, dinner: ME } })).toEqual(['night']);
  const off = (...names: string[]) => ({ isOn: (id: string) => !names.includes(id) });
  expect(ids(off('daily-food'))).toEqual(['gratitude', 'night']);
  expect(ids({ ...off('date-decision', 'compliment-jar', 'daily-gratitude'), vote: THEM, unreadCompliments: 1, gratitude: THEM })).toEqual(['dinner', 'night']);
  expect(ids({ isOn: () => false })).toEqual([]);
});

it('상대의 이름과 조사를 맞춰 상대가 한 것을 알려 준다', () => {
  const sub = (id: string, more: Partial<TodoInput>) => pickTodos(input(more)).find(t => t.id === id)?.sub;
  expect(sub('dinner', { meals: { breakfast: NOBODY, lunch: NOBODY, snack: NOBODY, dinner: THEM } })).toBe('지우가 먼저 올렸어요');
  expect(sub('gratitude', { gratitude: THEM, partnerName: '하늘' })).toBe('하늘이 먼저 적었어요 · 적으면 열려요');
  expect(sub('compliment', { unreadCompliments: 3 })).toBe('지우가 넣은 칭찬이 3개 있어요');
});

describe('[BR-TD4] 다 끝냈을 때', () => {
  const on = () => true;
  it('시간대마다 다음에 나올 것을 알려 준다', () => {
    expect(doneText(8, on)).toEqual({ title: '지금은 다 했어요', next: '점심때는 점심 밥과 간식이 나와요' });
    expect(doneText(13, on)).toEqual({ title: '지금은 다 했어요', next: '저녁에는 저녁 밥과 오늘의 고마움이 나와요' });
    expect(doneText(21, on)).toEqual({ title: '오늘은 여기까지', next: '내일 아침에는 좋은 아침 한 마디와 상태 한 줄이 나와요' });
    expect(doneText(2, on).next).toBe('아침에는 좋은 아침 한 마디와 상태 한 줄이 나와요');
  });
  it('꺼 둔 기능은 이름을 대지 않고, 나올 것이 없으면 비운다', () => {
    expect(doneText(8, id => id !== 'daily-food')).toEqual({ title: '지금은 다 했어요', next: null });
    expect(doneText(21, id => id !== 'mood-share').next).toBe('내일 아침에는 좋은 아침 한 마디와 아침 밥이 나와요');
  });
});
