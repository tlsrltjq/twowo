import { addDaysYMD, monthRangeYMD, startOfWeekYMD } from '../utils/date';

/** 사진 묶음 하나. 이번 주·지난주·그 전 주는 주 단위, 그보다 앞은 달 단위. */
export interface Period {
  /** 주소에 쓰는 이름. 'w-2026-12-20' 또는 'm-2026-11' */
  id: string;
  label: string;
  from: string;
  to: string;
}

const short = (ymd: string) => `${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8, 10))}`;

function week(start: string, today: string): Period {
  const weeksAgo = Math.round((Date.parse(startOfWeekYMD(today)) - Date.parse(start)) / (7 * 86_400_000));
  const to = addDaysYMD(start, 6);
  const label = weeksAgo === 0 ? '이번 주' : weeksAgo === 1 ? '지난주' : `${short(start)} - ${short(to)}`;
  return { id: `w-${start}`, label, from: start, to };
}

function month(ym: string, today: string): Period {
  const [y = 0, m = 1] = ym.split('-').map(Number);
  const { first, last } = monthRangeYMD(y, m);
  return { id: `m-${ym}`, label: ym.slice(0, 4) === today.slice(0, 4) ? `${m}월` : `${y}년 ${m}월`, from: first, to: last };
}

export const thisWeek = (today: string): Period => week(startOfWeekYMD(today), today);

/** 주 단위로 보여 주는 가장 앞선 날(그 전 주의 일요일) */
const oldestWeekStart = (today: string) => addDaysYMD(startOfWeekYMD(today), -14);

/** 그날의 사진이 들어가는 묶음 */
export function periodOf(date: string, today: string): Period {
  const oldest = oldestWeekStart(today);
  if (date >= oldest) return week(startOfWeekYMD(date), today);
  const p = month(date.slice(0, 7), today);
  // 달 가운데 뒷부분이 주 묶음에 이미 들어가 있으면 겹치지 않게 자른다.
  return p.to >= oldest ? { ...p, to: addDaysYMD(oldest, -1) } : p;
}

/** 그날보다 앞선 묶음 count 개. 새것부터 */
export function periodsBefore(date: string, today: string, count: number): Period[] {
  const periods: Period[] = [];
  for (let edge = date; periods.length < count; edge = periods.at(-1)!.from) periods.push(periodOf(addDaysYMD(edge, -1), today));
  return periods;
}

/** 주소의 이름을 묶음으로. 모르는 이름이면 null */
export function parsePeriod(id: string, today: string): Period | null {
  if (/^w-\d{4}-\d{2}-\d{2}$/.test(id)) return week(id.slice(2), today);
  if (/^m-\d{4}-\d{2}$/.test(id)) return periodOf(`${id.slice(2)}-01`, today);
  return null;
}
