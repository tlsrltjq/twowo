import { AlbumEntry, getLatestBefore } from './index';
import { Period, periodOf, thisWeek } from './periods';

export interface Bundle { period: Period; cover: AlbumEntry }

/** 이번 주보다 앞선 묶음을 새것부터 count 개. 사진이 없는 주와 달은 건너뛴다. */
export async function getPastBundles(coupleId: string, today: string, count: number, before?: string): Promise<{ bundles: Bundle[]; next: string | null }> {
  const bundles: Bundle[] = [];
  let edge = before ?? thisWeek(today).from;
  while (bundles.length < count) {
    const cover = await getLatestBefore(coupleId, edge);
    if (!cover) return { bundles, next: null };
    const period = periodOf(cover.date, today);
    bundles.push({ period, cover });
    edge = period.from;
  }
  return { bundles, next: edge };
}
