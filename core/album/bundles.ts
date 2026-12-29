import { addDaysYMD } from '../utils/date';
import { AlbumEntry, getLatestBefore, getLatestIn } from './index';
import { Period, periodOf, periodsBefore, thisWeek } from './periods';

export interface Bundle { period: Period; cover: AlbumEntry }

/** 이번 주(또는 before)보다 앞선 묶음을 새것부터 count 개까지. 사진이 없는 주와 달은 빠진다. 더 앞에 남은 것이 없으면 next 가 null. */
export async function getPastBundles(coupleId: string, today: string, count: number, before?: string): Promise<{ bundles: Bundle[]; next: string | null }> {
  let edge = before ?? thisWeek(today).from;
  for (;;) {
    // 하나씩 차례로 물으면 묶음 수만큼 기다린다. 바로 앞의 묶음들과 그보다 앞에 남은 것이 있는지를 한꺼번에 묻는다.
    const periods = periodsBefore(edge, today, count);
    const [older, ...covers] = await Promise.all([getLatestBefore(coupleId, periods.at(-1)!.from), ...periods.map(period => getLatestIn(coupleId, period))]);
    const bundles = periods.flatMap((period, i) => { const cover = covers[i]; return cover ? [{ period, cover }] : []; });
    const next = older && addDaysYMD(periodOf(older.date, today).to, 1);
    if (bundles.length > 0 || !next) return { bundles, next };
    edge = next; // 오래 비어 있었다. 사진이 있는 곳까지 건너뛴다.
  }
}
