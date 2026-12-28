import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useAttempt } from '../../components/useAttempt';
import { AlbumEntry, subscribeAlbumOf } from '../../core/album';
import { useLive } from '../../core/firestore-hooks';
import type { PickedPhoto } from '../../core/photos/pick';
import { haptic } from '../../design-system/haptics';
import type { Cell } from './Board';
import { BingoBoard, checkCell, checkLines, uncheckCell } from './index';

/** 판에 저장된 그대로의 칸들. 작은 사진은 사진 목록에서 온다. */
export function useSavedCells(board: BingoBoard | null): Cell[] {
  const album = useLive<AlbumEntry[]>(board && Object.keys(board.photos).length > 0 ? `bingo-photos:${board.id}` : null, (next, fail) => subscribeAlbumOf(board!.coupleId, board!.id, next, fail));
  return useMemo(() => (board?.items ?? []).map((text, i): Cell => {
    const ref = board!.photos[i]?.ref;
    return { text, done: i in board!.checkedItems, photo: ref ? { source: ref, thumb: album.data?.find(e => e.ref === ref)?.thumb ?? null } : null, saving: false };
  }), [board, album.data]);
}

type Change = Pick<Cell, 'done' | 'photo' | 'saving'>;
/** 저장이 끝난 뒤 서버에서 바뀐 판이 올 때까지 바꾼 모습을 잠깐 더 둔다 */
const SETTLE_MS = 1500;
const without = (all: Record<number, Change>, index: number) => Object.fromEntries(Object.entries(all).filter(([key]) => Number(key) !== index));

/**
 * BR-4/5/11: 누른 칸을 먼저 바꿔 보이고 하나씩 차례로 저장한다. 저장하지 못한 칸은 원래대로 돌아간다.
 * 줄을 완성하면 완성한 기기에서만 햅틱을 낸다(BR-7).
 */
export function useCells(board: BingoBoard | null, uid: string) {
  const saved = useSavedCells(board);
  const [changes, setChanges] = useState<Record<number, Change>>({});
  const [failed, setFailed] = useState(false);
  const attempt = useAttempt();
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** 저장하는 중인 칸. 화면이 다시 그려지기 전에 두 번 눌러도 한 번만 한다. */
  const running = useRef(new Set<number>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => { const all = timers.current; return () => all.forEach(clearTimeout); }, []);

  const cells = useMemo(() => saved.map((cell, i) => ({ ...cell, ...changes[i] })), [saved, changes]);

  const save = useCallback((index: number, change: Change, work: () => Promise<unknown>) => {
    const swap = (from: Change, to: Change | null) => setChanges(all => (all[index] !== from ? all : to ? { ...all, [index]: to } : without(all, index)));
    running.current.add(index);
    setFailed(false);
    setChanges(all => ({ ...all, [index]: change }));
    queue.current = queue.current.then(async () => {
      try {
        await attempt(work);
        const settled = { ...change, saving: false };
        swap(change, settled);
        const timer = setTimeout(() => { timers.current.delete(timer); swap(settled, null); }, SETTLE_MS);
        timers.current.add(timer);
      } catch (error) {
        console.error('[couple-bingo] 저장하지 못했어요', error);
        haptic.warning();
        swap(change, null);
        setFailed(true);
      } finally {
        running.current.delete(index);
      }
    });
  }, [attempt]);

  const linesOf = (list: Cell[]) => checkLines(Object.fromEntries(list.flatMap((cell, i) => (cell.done ? [[i, true]] : [])))).length;

  return {
    cells, failed,
    checked: cells.filter(c => c.done).length,
    lines: linesOf(cells),
    /** 했다고 표시한다. 이미 한 칸에 사진을 주면 사진만 붙이거나 바꾼다. */
    check: (index: number, photo: PickedPhoto | null) => {
      if (running.current.has(index)) return;
      const now = cells[index]!;
      const lines = linesOf(cells.map((c, i) => (i === index ? { ...c, done: true } : c)));
      if (!now.done && lines > linesOf(cells)) { haptic.success(); AccessibilityInfo.announceForAccessibility(`${lines}줄 완성`); } else haptic.light();
      save(index, { done: true, photo: photo ? { source: photo.uri, thumb: photo.uri } : now.photo, saving: true }, () => checkCell(board!.coupleId, board!.id, uid, index, photo));
    },
    uncheck: (index: number) => {
      if (running.current.has(index)) return;
      haptic.select();
      save(index, { done: false, photo: null, saving: true }, () => uncheckCell(board!.id, index));
    },
  };
}
