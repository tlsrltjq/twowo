import { eulReul, eunNeun, euroRo, iGa, waGwa } from './josa';

it('받침이 있으면 이·은·을·과, 없으면 가·는·를·와', () => {
  expect([iGa('지우'), iGa('민준')]).toEqual(['지우가', '민준이']);
  expect([eunNeun('지우'), eunNeun('민준')]).toEqual(['지우는', '민준은']);
  expect([eulReul('바다'), eulReul('하늘')]).toEqual(['바다를', '하늘을']);
  expect([waGwa('바다'), waGwa('하늘')]).toEqual(['바다와', '하늘과']);
});

it('한글이 아닌 이름도 소리에 맞춘다', () => {
  expect(iGa('Sam')).toBe('Sam이');
  expect(iGa('Amy')).toBe('Amy가');
  expect(iGa('커플1')).toBe('커플1이');
  expect(iGa('')).toBe('가');
});

it('받침이 있으면 으로, 없거나 ㄹ 이면 로', () => {
  expect(['영화관', '카페', '방탈출', 'Bar', '1978'].map(euroRo)).toEqual(['영화관으로', '카페로', '방탈출로', 'Bar로', '1978로']);
});
