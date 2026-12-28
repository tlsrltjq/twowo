import { parsePeriod, periodOf, thisWeek } from './periods';

const TODAY = '2026-12-28'; // 월요일

it('[BR-AL3] 이번 주·지난주·그 전 주는 주 단위, 그보다 앞은 달 단위로 묶는다', () => {
  expect(thisWeek(TODAY)).toEqual({ id: 'w-2026-12-27', label: '이번 주', from: '2026-12-27', to: '2027-01-02' });
  expect(periodOf('2026-12-26', TODAY)).toMatchObject({ label: '지난주', from: '2026-12-20', to: '2026-12-26' });
  expect(periodOf('2026-12-13', TODAY)).toMatchObject({ label: '12.13 - 12.19' });
  expect(periodOf('2026-11-02', TODAY)).toEqual({ id: 'm-2026-11', label: '11월', from: '2026-11-01', to: '2026-11-30' });
  expect(periodOf('2025-02-10', TODAY)).toMatchObject({ label: '2025년 2월', to: '2025-02-28' });
});

it('[BR-AL3] 달의 뒷부분이 주 묶음에 들어가 있으면 달 묶음은 그 앞까지만 센다', () => {
  expect(periodOf('2026-12-12', TODAY)).toMatchObject({ id: 'm-2026-12', from: '2026-12-01', to: '2026-12-12' });
});

it('주소의 이름에서 같은 묶음을 되찾고, 모르는 이름은 null', () => {
  for (const date of ['2026-12-28', '2026-12-21', '2026-12-05', '2026-07-01']) {
    const period = periodOf(date, TODAY);
    expect(parsePeriod(period.id, TODAY)).toEqual(period);
  }
  expect(parsePeriod('x-1', TODAY)).toBeNull();
});
