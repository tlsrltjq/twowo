import { collection, deleteField, doc, DocumentData, DocumentReference, getDocsFromServer, limit, orderBy, query, QueryDocumentSnapshot, serverTimestamp, startAfter, Transaction, where, writeBatch } from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { listenQuery } from '../../core/firestore-hooks/listen';
import { forgetPhoto } from '../../core/photos';
import { dropPhoto, PhotoSource, putPhoto, readyPhoto } from '../../core/photos/attached';
import { getTodayKST } from '../../core/utils/date';
import { transact } from '../../core/utils/transact';
import { CELLS, checkLines } from './checkLines';
import type { BingoBoard, CellPhoto } from './types';

export { CELLS, checkLines, getBingoCells, LINES, nearestLine } from './checkLines';
export { DEFAULT_BINGO_ITEMS } from './defaultItems';
export type { BingoBoard, CellPhoto } from './types';

/** BR-8: 새로 적는 항목의 길이. 예전에 적은 긴 항목(50자까지)은 그대로 둔다. */
export const ITEM_MAX = 20;

const boards = (coupleId: string, status: BingoBoard['status']) =>
  query(collection(db, 'bingoBoards'), where('coupleId', '==', coupleId), where('status', '==', status));

function read(snap: QueryDocumentSnapshot<DocumentData>): BingoBoard {
  const d = snap.data({ serverTimestamps: 'estimate' });
  return {
    id: snap.id, coupleId: d.coupleId, boardType: d.boardType ?? 'couple', ownerUid: d.ownerUid ?? null, status: d.status,
    items: d.items ?? [], checkedItems: d.checkedItems ?? {}, photos: d.photos ?? {},
    checkedBy: Object.fromEntries(Object.entries(d.checkedBy ?? {}).map(([k, v]) => {
      const { uid, at } = v as { uid: string; at?: { toDate(): Date } | null };
      return [k, { uid, at: at?.toDate() ?? null }];
    })),
    startedAt: d.startedAt?.toDate() ?? null, completedAt: d.completedAt?.toDate() ?? null, pending: snap.metadata.hasPendingWrites,
  };
}

const startedLast = (a: BingoBoard, b: BingoBoard) => (b.startedAt?.getTime() ?? 0) - (a.startedAt?.getTime() ?? 0);

export interface Boards {
  /** 함께 채우는 판. 없으면 null */
  current: BingoBoard | null;
  /** 예전 앱에서 함께 돌리던 둘째·셋째 판과 개인 판. 지난 판에서 본다. */
  others: BingoBoard[];
}

/** BR-1: 함께 채우는 판은 하나다. 여럿이 남아 있으면 가장 나중에 시작한 것을 쓴다. */
export function arrange(active: BingoBoard[]): Boards {
  const [current = null] = active.filter(b => b.boardType === 'couple').sort(startedLast);
  return { current, others: active.filter(b => b !== current).sort(startedLast) };
}

const ACTIVE_MAX = 10;
export function subscribeBoards(coupleId: string, next: (boards: Boards) => void, fail?: (e: Error) => void): () => void {
  return listenQuery(query(boards(coupleId, 'active'), limit(ACTIVE_MAX)), read, items => next(arrange(items)), fail);
}

export const newBoardId = () => doc(collection(db, 'bingoBoards')).id;

/** BR-1/2/3/9: 새 판을 시작한다. 지금 판(previousId)은 지난 판으로 넘어간다. 같은 ID 로 다시 해도 하나만 생긴다. */
export async function startBoard(coupleId: string, items: string[], previousId: string | null, id: string = newBoardId()): Promise<void> {
  if (items.length !== CELLS) throw new Error('항목은 25개여야 합니다');
  if (items.some(t => t.trim() === '' || t.trim().length > ITEM_MAX)) throw new Error(`항목은 1~${ITEM_MAX}자여야 합니다`);
  const batch = writeBatch(db);
  if (previousId !== null && previousId !== id) batch.update(doc(db, 'bingoBoards', previousId), { status: 'completed', completedAt: serverTimestamp() });
  batch.set(doc(db, 'bingoBoards', id), {
    coupleId, boardType: 'couple', ownerUid: null, status: 'active', items: items.map(t => t.trim()),
    checkedItems: {}, checkedBy: {}, photos: {}, completedLines: [], startedAt: serverTimestamp(),
  });
  await batch.commit();
}

type Raw = { coupleId: string; items: string[]; checkedItems?: Record<string, true>; photos?: Record<string, CellPhoto> };

/** 판을 읽고 고친다. 바뀐 칸만 쓰므로 두 사람이 서로 다른 칸을 함께 눌러도 덮어쓰지 않는다. */
async function changeBoard<T>(boardId: string, change: (board: Raw, tx: Transaction, ref: DocumentReference) => Promise<T>): Promise<T> {
  const ref = doc(db, 'bingoBoards', boardId);
  return transact(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('빙고판을 찾을 수 없습니다');
    return change(snap.data() as Raw, tx, ref);
  });
}

/**
 * BR-4/5/11: 했다고 표시한다. 사진을 주면 그 칸에 붙인다. 이미 한 칸이면 누가 언제 했는지는 두고 사진만 바꾼다.
 * 이번에 새로 완성된 줄의 번호를 돌려준다.
 */
export async function checkCell(coupleId: string, boardId: string, uid: string, index: number, photo: PhotoSource | null = null): Promise<number[]> {
  const ready = photo && await readyPhoto(coupleId, uid, photo);
  const { lines, replaced } = await changeBoard(boardId, async (board, tx, ref) => {
    const before = board.checkedItems ?? {};
    const done = index in before;
    const old = board.photos?.[index]?.ref;
    if (done && !ready) return { lines: [], replaced: undefined };
    const after = checkLines({ ...before, [index]: true });
    if (ready) {
      await dropPhoto(tx, board.coupleId, old);
      await putPhoto(tx, board.coupleId, ready, { date: getTodayKST(), source: 'bingo', sourceId: boardId, by: uid });
    }
    await tx.update(ref, {
      ...(done ? {} : { [`checkedItems.${index}`]: true, [`checkedBy.${index}`]: { uid, at: serverTimestamp() }, completedLines: after }),
      ...(ready ? { [`photos.${index}`]: { ref: ready.url, by: uid } } : {}),
    });
    const had = checkLines(before);
    return { lines: after.filter(line => !had.includes(line)), replaced: old };
  });
  forgetPhoto(replaced);
  return lines;
}

/** BR-4/11: 한 것을 되돌린다. 붙은 사진도 함께 지워진다. */
export async function uncheckCell(boardId: string, index: number): Promise<void> {
  const gone = await changeBoard(boardId, async (board, tx, ref) => {
    const left = { ...board.checkedItems };
    delete left[index];
    const photo = board.photos?.[index]?.ref;
    await dropPhoto(tx, board.coupleId, photo);
    await tx.update(ref, { [`checkedItems.${index}`]: deleteField(), [`checkedBy.${index}`]: deleteField(), [`photos.${index}`]: deleteField(), completedLines: checkLines(left) });
    return photo;
  });
  forgetPhoto(gone);
}

/** BR-11: 칸에 붙은 사진만 지운다. 한 것은 그대로다. */
export async function deleteCellPhoto(boardId: string, photo: string): Promise<void> {
  await changeBoard(boardId, async (board, tx, ref) => {
    const index = Object.keys(board.photos ?? {}).find(k => board.photos![k]!.ref === photo);
    if (index === undefined) return;
    await dropPhoto(tx, board.coupleId, photo);
    await tx.update(ref, { [`photos.${index}`]: deleteField() });
  });
  forgetPhoto(photo);
}

/** BR-8/12: 아직 안 한 칸의 항목을 고친다. */
export async function renameItem(boardId: string, index: number, text: string): Promise<void> {
  const item = text.trim();
  if (item === '' || item.length > ITEM_MAX) throw new Error(`항목은 1~${ITEM_MAX}자여야 합니다`);
  await changeBoard(boardId, async (board, tx, ref) => {
    if (index in (board.checkedItems ?? {})) throw new Error('이미 한 칸은 고칠 수 없습니다');
    await tx.update(ref, { items: board.items.map((old, i) => (i === index ? item : old)) });
  });
}

export type BoardCursor = QueryDocumentSnapshot<DocumentData>;

/** 끝낸 판을 나중 것부터 나눠 읽는다. */
export async function getPastBoards(coupleId: string, size: number, after: BoardCursor | null): Promise<{ items: BingoBoard[]; next: BoardCursor | null }> {
  const snap = await getDocsFromServer(query(boards(coupleId, 'completed'), orderBy('completedAt', 'desc'), limit(size), ...(after ? [startAfter(after)] : [])));
  return { items: snap.docs.map(read), next: snap.docs.length < size ? null : snap.docs.at(-1)! };
}

/** 우리 탭의 한 줄: 지금 판에서 채운 칸과 완성한 줄. 판이 없으면 null */
export async function getBingoSummary(coupleId: string): Promise<{ checked: number; lines: number } | null> {
  const { current } = arrange((await getDocsFromServer(query(boards(coupleId, 'active'), limit(ACTIVE_MAX)))).docs.map(read));
  return current && { checked: Object.keys(current.checkedItems).length, lines: checkLines(current.checkedItems).length };
}
