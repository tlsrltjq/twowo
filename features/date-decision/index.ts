import { collection, deleteDoc, doc, DocumentData, getDocsFromServer, limit, orderBy, query, QueryDocumentSnapshot, serverTimestamp, setDoc, where } from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { listenQuery } from '../../core/firestore-hooks/listen';
import { steadily } from '../../core/utils/firestore';
import { transact } from '../../core/utils/transact';

export const TITLE_MAX = 60;

export interface DateCandidate {
  id: string;
  title: string;
  createdBy: string;
  createdAt: Date;
  /** 이 휴대폰에서 적었고 아직 서버에 닿지 않았다 */
  pending: boolean;
}

export interface VoteSession {
  id: string;
  status: 'in_progress' | 'revealed' | 'cancelled';
  /** { [uid]: 고른 후보 ID } */
  choices: Record<string, string>;
  /** { [후보 ID]: 제목 }. 고를 때 함께 적어 두어 후보를 나중에 지워도 결과를 읽을 수 있다. */
  titles: Record<string, string>;
  /** 이 라운드에서 고를 수 있는 후보. null 이면 모두 */
  pool: string[] | null;
  /** 서로 달라서 하나를 뽑았을 때 뽑힌 후보 */
  drawnId: string | null;
  startedAt: Date | null;
  revealedAt: Date | null;
}

const sessions = () => collection(db, 'voteSessions');
const candidates = () => collection(db, 'dateCandidates');

const toCandidate = (d: QueryDocumentSnapshot): DateCandidate => {
  const data = d.data({ serverTimestamps: 'estimate' });
  return { id: d.id, title: data['title'], createdBy: data['createdBy'], createdAt: data['createdAt']?.toDate() ?? new Date(), pending: d.metadata.hasPendingWrites };
};

const toSession = (d: QueryDocumentSnapshot): VoteSession => {
  const data: DocumentData = d.data({ serverTimestamps: 'estimate' });
  return {
    id: d.id, status: data['status'], choices: data['choices'] ?? {}, titles: data['titles'] ?? {}, pool: data['pool'] ?? null, drawnId: data['drawnId'] ?? null,
    startedAt: data['startedAt']?.toDate() ?? null, revealedAt: data['revealedAt']?.toDate() ?? null,
  };
};

const latest = (coupleId: string, status: VoteSession['status'], count: number) =>
  query(sessions(), where('coupleId', '==', coupleId), where('status', '==', status), orderBy('startedAt', 'desc'), limit(count));

// ─── 후보 ─────────────────────────────────────────────────────────────────────

/** 후보 목록. 먼저 적은 것부터 */
export function subscribeCandidates(coupleId: string, next: (list: DateCandidate[]) => void, fail?: (e: Error) => void): () => void {
  return listenQuery(query(candidates(), where('coupleId', '==', coupleId), orderBy('createdAt', 'asc')), toCandidate, next, fail);
}

export const newCandidateId = (): string => doc(candidates()).id;

/** 같은 id 로 다시 불러도 후보가 둘 생기지 않는다 */
export async function addCandidate(coupleId: string, uid: string, title: string, id = newCandidateId()): Promise<void> {
  await setDoc(doc(db, 'dateCandidates', id), { coupleId, title: title.trim(), createdBy: uid, createdAt: serverTimestamp() });
}

export async function removeCandidate(id: string): Promise<void> {
  await deleteDoc(doc(db, 'dateCandidates', id));
}

// ─── 고르기 ───────────────────────────────────────────────────────────────────

/** 고르는 중인 라운드. 없으면 null */
export function subscribeOpenRound(coupleId: string, next: (round: VoteSession | null) => void, fail?: (e: Error) => void): () => void {
  return listenQuery(latest(coupleId, 'in_progress', 1), toSession, rounds => next(rounds[0] ?? null), fail);
}

/** 가장 최근에 공개된 결과. 없으면 null */
export function subscribeLastResult(coupleId: string, next: (round: VoteSession | null) => void, fail?: (e: Error) => void): () => void {
  return listenQuery(latest(coupleId, 'revealed', 1), toSession, rounds => next(rounds[0] ?? null), fail);
}

export async function getVoteHistory(coupleId: string, count = 30): Promise<VoteSession[]> {
  return (await getDocsFromServer(latest(coupleId, 'revealed', count))).docs.map(toSession);
}

/**
 * 고르기를 시작하고 그 라운드의 ID 를 돌려준다. 상대가 먼저 시작했으면 그 라운드에 함께한다.
 * pool 은 "이 둘로 다시"처럼 후보를 좁힐 때만 준다.
 */
export async function startNewRound(coupleId: string, uid: string, pool?: string[]): Promise<string> {
  const open = async (count: number) => (await getDocsFromServer(latest(coupleId, 'in_progress', count))).docs;
  const [already] = await open(1);
  if (already) return already.id;
  const ref = doc(sessions());
  await setDoc(ref, { coupleId, status: 'in_progress', choices: {}, ...(pool ? { pool } : {}), startedAt: serverTimestamp() });
  // 둘이 함께 눌러 두 개가 생겼으면 하나만 남긴다. 나머지가 남으면 이번 고르기가 끝난 뒤에 다시 떠오른다.
  // 이미 고른 사람이 있는 것을 남기고, 없으면 나중 것을 남긴다.
  // 겹쳤는지 보지 못했거나, 상대도 같은 것을 거두는 중이라 거절돼도 시작은 된 것이다.
  const rounds = await steadily(() => open(5)).catch(() => []);
  const kept = rounds.find(round => Object.keys(round.data()['choices'] ?? {}).length > 0) ?? rounds[0];
  await Promise.all(rounds.filter(round => round !== kept).map(round => cancelRound(round.id, uid).catch(() => {})));
  return kept?.id ?? ref.id;
}

/** 하나를 고른다. 두 사람이 모두 고르면 같은 쓰기에서 공개된다(BR-5). */
export async function castVote(sessionId: string, uid: string, candidate: Pick<DateCandidate, 'id' | 'title'>, memberIds: string[]): Promise<void> {
  const ref = doc(db, 'voteSessions', sessionId);
  await transact(async tx => {
    const data = (await tx.get(ref)).data();
    if (!data) throw new Error('session not found');
    // 답을 받지 못해 다시 누른 경우. 이미 저장돼 있다.
    if (data['choices'][uid] === candidate.id) return;
    const choices = { ...data['choices'], [uid]: candidate.id };
    const done = memberIds.every(id => id in choices);
    tx.update(ref, { choices, titles: { ...data['titles'], [candidate.id]: candidate.title }, ...(done ? { status: 'revealed', revealedAt: serverTimestamp() } : {}) });
  });
}

/** 공개하지 않고 그만둔다. 후보는 그대로 남는다. */
export async function cancelRound(sessionId: string, uid: string): Promise<void> {
  const ref = doc(db, 'voteSessions', sessionId);
  await transact(async tx => {
    if ((await tx.get(ref)).data()?.['status'] === 'in_progress') tx.update(ref, { status: 'cancelled', cancelledBy: uid, cancelledAt: serverTimestamp() });
  });
}

/** 서로 다르게 골랐을 때 둘 중 하나를 뽑는다. 두 휴대폰이 함께 눌러도 먼저 뽑힌 것 하나로 정해진다. */
export async function drawOne(sessionId: string): Promise<void> {
  const ref = doc(db, 'voteSessions', sessionId);
  await transact(async tx => {
    const data = (await tx.get(ref)).data();
    if (!data || data['drawnId']) return;
    const picked = Object.values<string>(data['choices']);
    tx.update(ref, { drawnId: picked[Math.floor(Math.random() * picked.length)] });
  });
}

// ─── 결과 읽기 ────────────────────────────────────────────────────────────────

/** 후보의 이름. 제목을 함께 적어 두지 않던 예전 라운드는 남아 있는 후보에서 찾는다. */
export const titleIn = (round: VoteSession, id: string, list: DateCandidate[]): string =>
  round.titles[id] ?? list.find(c => c.id === id)?.title ?? '지워진 후보';

/** 가기로 정해진 후보: 같이 고른 곳이거나 뽑힌 곳. 서로 다른 채면 null */
export function decidedId(round: VoteSession): string | null {
  const [a, b] = Object.values(round.choices);
  return round.drawnId ?? (a !== undefined && a === b ? a : null);
}

/** 결과 한 줄: '방탈출', 정하지 못했으면 '방탈출 / 영화관' */
export function resultLine(round: VoteSession, list: DateCandidate[]): string {
  const decided = decidedId(round);
  return (decided ? [decided] : Object.values(round.choices)).map(id => titleIn(round, id, list)).join(' / ');
}
