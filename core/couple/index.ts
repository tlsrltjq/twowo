import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';

import { db } from '../config/firebase';
import { generateCode } from './generateCode';
import { Couple, JoinError } from './types';

function newDocId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 20; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

// BR-1: 로그인 직후 users 문서가 반드시 존재해야 한다. 없으면 자동 생성.
// 이름의 기준은 Firestore 다. Auth 의 이름은 가입할 때 값이라 문서에 이름이 없을 때만 채운다.
export async function ensureUserDoc(uid: string, displayName: string): Promise<void> {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, { id: uid, displayName, coupleId: null });
  } else if (displayName && !String(snap.data()?.displayName ?? '').trim()) {
    await setDoc(ref, { displayName }, { merge: true });
  }
}

// BR-0: 코드 발급 전 coupleId 확보. 이미 있으면 그대로 반환.
export async function ensureCouple(uid: string): Promise<{ coupleId: string }> {
  const userRef = doc(db, 'users', uid);
  const coupleId = newDocId();
  const coupleRef = doc(db, 'couples', coupleId);
  return runTransaction(db, async (tx) => {
    const user = await tx.get(userRef);
    if (!user.exists()) throw new Error('사용자 정보를 찾을 수 없습니다');
    const existing = user.data()!.coupleId as string | null;
    if (existing) {
      const oldCouple = await tx.get(doc(db, 'couples', existing));
      if (oldCouple.exists() && oldCouple.data()!.status === 'active') return { coupleId: existing };
      if (oldCouple.exists() && oldCouple.data()!.status !== 'disconnected') throw new Error('이전 연결 상태를 확인할 수 없습니다');
    }
    tx.set(coupleRef, { id: coupleId, memberIds: [uid], createdAt: serverTimestamp(), status: 'active' });
    tx.update(userRef, { coupleId });
    return { coupleId };
  });
}

// BR-2, BR-3: 6자리 코드 발급. 남아 있는 이전 코드만 트랜잭션에서 삭제.
export async function createInvite(uid: string): Promise<{ code: string; expiresAt: Date; coupleId: string }> {
  const { coupleId } = await ensureCouple(uid);
  const userRef = doc(db, 'users', uid);
  const code = generateCode();
  const expiresAt = new Date(Date.now() + 24 * 3600 * 1000);
  const newInviteRef = doc(db, 'invitations', code);
  await runTransaction(db, async (tx) => {
    const userSnap = await tx.get(userRef);
    const coupleSnap = await tx.get(doc(db, 'couples', coupleId));
    const members = coupleSnap.data()?.memberIds;
    if (userSnap.data()?.coupleId !== coupleId || coupleSnap.data()?.status !== 'active' ||
        !Array.isArray(members) || members.length !== 1 || members[0] !== uid) {
      throw new Error('초대할 수 없는 연결 상태입니다');
    }
    const oldCode: string | undefined = userSnap.data()?.activeInviteCode;
    const previous = oldCode ? await tx.get(doc(db, 'invitations', oldCode)) : null;
    if (previous?.exists() && oldCode !== code) tx.delete(doc(db, 'invitations', oldCode!));
    tx.set(newInviteRef, {
      coupleId,
      createdBy: uid,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromDate(expiresAt),
    });
    tx.update(userRef, { activeInviteCode: code });
  });
  return { code, expiresAt, coupleId };
}

// BR-4~8: 코드 입력 후 커플 연결. 실패 시 JoinError.
// 트랜잭션: couples + users 업데이트만 원자적 처리.
// 초대 코드 삭제는 트랜잭션 완료 후 별도 deleteDoc (getAfter 교차오염 회피, ADR-020).
export async function joinByCode(uid: string, code: string): Promise<{ coupleId: string }> {
  await getUserCoupleId(uid);
  const invDocRef = doc(db, 'invitations', code);
  let resultCoupleId = '';
  await runTransaction(db, async (tx) => {
    const inv = await tx.get(invDocRef);
    if (!inv.exists() || inv.data()?.usedBy) throw new JoinError('not_found');

    const { coupleId, createdBy, expiresAt } = inv.data() as {
      coupleId: string;
      createdBy: string;
      expiresAt: { toMillis(): number };
    };
    if (expiresAt.toMillis() < Date.now()) throw new JoinError('expired');
    if (createdBy === uid) throw new JoinError('self');

    const userRef = doc(db, 'users', uid);
    const userSnap = await tx.get(userRef);
    if (userSnap.exists() && userSnap.data()!.coupleId) throw new JoinError('already_joined');

    const coupleRef = doc(db, 'couples', coupleId);
    const couple = await tx.get(coupleRef);
    if (!couple.exists() || couple.data()!.status !== 'active') throw new JoinError('not_found');
    const memberIds = couple.data()!.memberIds as string[];
    if (memberIds.length >= 2) throw new JoinError('couple_full');

    tx.update(coupleRef, { memberIds: [...memberIds, uid] });
    tx.update(userRef, { coupleId });
    tx.update(invDocRef, { usedBy: uid });
    resultCoupleId = coupleId;
  });
  // 트랜잭션 완료 후 초대 코드 삭제: invitations.usedBy == uid 조건으로 허용.
  await deleteDoc(invDocRef).catch(() => {
    // 연결은 이미 완료됐다. 사용 표시된 코드는 재사용할 수 없고 TTL이 정리한다.
  });
  return { coupleId: resultCoupleId };
}

export async function getUserCoupleId(uid: string): Promise<string | null> {
  return runTransaction(db, async (tx) => {
    const userRef = doc(db, 'users', uid);
    const snap = await tx.get(userRef);
    const coupleId = snap.exists() ? ((snap.data()!.coupleId as string | null) ?? null) : null;
    if (!coupleId) return null;
    const couple = await tx.get(doc(db, 'couples', coupleId));
    if (!couple.exists() || couple.data()!.status === 'disconnected') {
      tx.update(userRef, { coupleId: null });
      return null;
    }
    return coupleId;
  });
}

// 초대 대기 중인 1인 커플은 앱 재실행 후에도 연결 화면에 머무른다.
export async function getConnectedCoupleId(uid: string): Promise<string | null> {
  const coupleId = await getUserCoupleId(uid);
  if (!coupleId) return null;
  const couple = await getDoc(doc(db, 'couples', coupleId));
  return couple.data()?.status === 'active' && couple.data()?.memberIds?.length === 2 ? coupleId : null;
}

// 둘 다 초대를 만든 경우, 내 대기 초대만 취소한 뒤 상대방 코드로 합류한다.
// 상대방이 먼저 합류했다면 트랜잭션 재시도에서 정원을 확인해 연결을 끊지 않는다.
export async function cancelPendingInvite(uid: string): Promise<void> {
  await runTransaction(db, async tx => {
    const userRef = doc(db, 'users', uid);
    const user = await tx.get(userRef);
    const coupleId = user.data()?.coupleId;
    if (!coupleId) return;
    const coupleRef = doc(db, 'couples', coupleId);
    const couple = await tx.get(coupleRef);
    if (couple.data()?.status !== 'active' || couple.data()?.memberIds?.length !== 1 || couple.data()?.memberIds[0] !== uid) {
      throw new Error('대기 중인 내 초대만 취소할 수 있습니다');
    }
    const code = user.data()?.activeInviteCode;
    const inviteRef = code ? doc(db, 'invitations', code) : null;
    const invitation = inviteRef ? await tx.get(inviteRef) : null;
    if (inviteRef && invitation?.exists()) tx.delete(inviteRef);
    tx.update(coupleRef, { status: 'disconnected', disconnectedAt: serverTimestamp(), disconnectedBy: uid });
    tx.update(userRef, { coupleId: null });
  });
}

export function subscribeCouple(coupleId: string, cb: (couple: Couple) => void, onError?: (error: Error) => void): () => void {
  return onSnapshot(doc(db, 'couples', coupleId), (snap) => {
    if (snap.exists()) cb({ id: snap.id, ...snap.data() } as Couple);
  }, error => onError?.(error));
}

export { disconnectCouple } from './disconnect';
export type { Couple, JoinError, JoinErrorReason } from './types';
