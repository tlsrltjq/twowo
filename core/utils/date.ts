const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function nowKST(): Date {
  return new Date(Date.now() + KST_OFFSET_MS);
}

export function getTodayKST(): string {
  const kst = nowKST();
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// 'YYYY-MM-DD' KST 날짜 기준으로 오늘까지 경과 일수 (D+N 계산)
export function getDaysSince(dateStr: string): number {
  const today = getTodayKST();
  const [ty = 0, tm = 1, td = 1] = today.split('-').map(Number);
  const [sy = 0, sm = 1, sd = 1] = dateStr.split('-').map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td);
  const sinceMs = Date.UTC(sy, sm - 1, sd);
  return Math.floor((todayMs - sinceMs) / (1000 * 60 * 60 * 24));
}

// ── 하루의 기준은 KST(ADR-009) ─────────────────────────────────
// 날짜 비교는 'YYYY-MM-DD' 문자열로 한다. 문자열은 언제나 KST 의 날이다.
// 종일 일정은 고른 날의 UTC 00:00(= KST 09:00)으로 저장한다.

/** 어떤 순간이 KST 로 며칠인지 */
export function toKSTYMD(d: Date): string {
  return new Date(d.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** '2026-12-30' → '2026년 12월 30일' */
export function formatYMD(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

/** 그날의 요일 한 글자 */
export function weekdayOf(ymd: string): string {
  return WEEKDAYS[new Date(`${ymd}T00:00:00Z`).getUTCDay()]!;
}

/** '2026-12-24' → '12월 24일'. 올해가 아니면 연도를 붙인다. */
export function formatDay(ymd: string, today: string = getTodayKST()): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return `${ymd.slice(0, 4) === today.slice(0, 4) ? '' : `${y}년 `}${m}월 ${d}일`;
}

/** '2026-12-24' → '12월 24일 목요일'. 올해가 아니면 연도를 붙인다. */
export const formatDayLong = (ymd: string, today: string = getTodayKST()): string => `${formatDay(ymd, today)} ${weekdayOf(ymd)}요일`;

/** a 에서 b 까지의 날수. b 가 앞서면 음수. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** '오늘' · '내일' · '3일 뒤' · '어제' · '3일 전' */
export function relativeDay(ymd: string, today: string = getTodayKST()): string {
  const n = daysBetween(today, ymd);
  if (n === 0) return '오늘';
  if (n === 1) return '내일';
  if (n === -1) return '어제';
  return n > 0 ? `${n}일 뒤` : `${-n}일 전`;
}

/** '19:00' → '저녁 7:00' */
export function formatClock(time: string): string {
  const [h = 0, m = 0] = time.split(':').map(Number);
  const part = h < 5 ? '새벽' : h < 12 ? '오전' : h === 12 ? '낮' : h < 18 ? '오후' : h < 22 ? '저녁' : '밤';
  return `${part} ${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')}`;
}

/** '21:00' → '저녁 9시' · '21:30' → '저녁 9:30' */
export const formatHour = (time: string): string => formatClock(time).replace(/:00$/, '시');

/** 어떤 순간이 KST 로 몇 시 몇 분인지 'HH:mm' */
export function toKSTTime(d: Date): string {
  return new Date(d.getTime() + KST_OFFSET_MS).toISOString().slice(11, 16);
}

/** KST 로 그날 그 시각인 순간 */
export function kstMoment(ymd: string, time: string): Date {
  return new Date(Date.parse(`${ymd}T${time}:00Z`) - KST_OFFSET_MS);
}

/** KST 로 그날이 시작하는 순간(00:00) */
export function kstDayStart(ymd: string): Date {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) - KST_OFFSET_MS);
}

/** KST 로 그날이 끝나는 순간(23:59:59.999) */
export function kstDayEnd(ymd: string): Date {
  return new Date(kstDayStart(ymd).getTime() + DAY_MS - 1);
}

/** 고른 날짜를 종일 일정의 저장 값으로 */
export function eventDateFromYMD(ymd: string): Date {
  return new Date(`${ymd}T00:00:00Z`);
}

export function addDaysYMD(ymd: string, n: number): string {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** 그 주의 일요일 */
export function startOfWeekYMD(ymd: string): string {
  return addDaysYMD(ymd, -new Date(`${ymd}T00:00:00Z`).getUTCDay());
}

export function monthRangeYMD(year: number, month: number): { first: string; last: string } {
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  return { first: ymd(new Date(Date.UTC(year, month - 1, 1))), last: ymd(new Date(Date.UTC(year, month, 0))) };
}

/** 다음 KST 자정까지 남은 시간 */
export function msUntilNextKSTMidnight(now: number = Date.now()): number {
  return DAY_MS - ((now + KST_OFFSET_MS) % DAY_MS);
}

// 기기 시간대 기준 'YYYY-MM-DD'. 날짜 선택기가 돌려준 값과, 화면에 그리려고 parseYMD 로 만든 Date 에만 쓴다.
// 저장된 시각을 날짜로 바꿀 때는 toKSTYMD.
export function toLocalYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseYMD(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y ?? 0, (m ?? 1) - 1, d ?? 1);
}

export function addDays(d: Date, n: number): Date {
  const date = new Date(d);
  date.setDate(date.getDate() + n);
  return date;
}

export type AnniversaryMarker = { dateString: string; label: string; isYearly: boolean };

// 사귀기 시작한 날(base)부터 [from, to] 범위 내의 100일·주년 마커 목록 반환. 모두 'YYYY-MM-DD'.
// 100일: base +99일, +199일, ... (N×100 번째 날)
// 주년: 같은 월일로 N년 후 (주년이 100일과 겹치면 주년 우선)
export function getAnniversaryMarkers(base: string, from: string, to: string): AnniversaryMarker[] {
  const markers: AnniversaryMarker[] = [];
  const inRange = (ymd: string) => ymd >= from && ymd <= to;

  // 만난날 (기념일 당일)
  if (inRange(base)) markers.push({ dateString: base, label: '만난 날', isYearly: true });

  // 주년. 2월 29일은 평년에 3월 1일로 넘어간다.
  const [y = 0, m = 1, d = 1] = base.split('-').map(Number);
  for (let year = 1; year <= 100; year++) {
    const ymd = new Date(Date.UTC(y + year, m - 1, d)).toISOString().slice(0, 10);
    if (ymd > to) break;
    if (inRange(ymd)) markers.push({ dateString: ymd, label: `${year}주년`, isYearly: true });
  }

  // 100일 (만난날·주년과 겹치면 제외)
  const yearlySet = new Set(markers.map(x => x.dateString));
  for (let n = 1; n <= 5000; n++) {
    const ymd = addDaysYMD(base, n * 100 - 1);
    if (ymd > to) break;
    if (inRange(ymd) && !yearlySet.has(ymd)) markers.push({ dateString: ymd, label: `${n * 100}일`, isYearly: false });
  }

  return markers;
}
