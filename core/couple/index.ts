import {
  deleteDoc,
  doc,
  getDocFromServer,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';

import { db } from '../config/firebase';
import { tsToDate } from '../utils/firestore';
import { generateCode } from './generateCode';
import { Couple, JoinError } from './types';

function newDocId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 20; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

export interface Account {
  /** 비어 있으면 아직 이름을 적지 않은 사람 */
  name: string;
  /** 이어졌거나 끊긴 커플. 어느 쪽인지는 readConnection 이 가린다. */
  coupleId: string | null;
  /** 지우다 만 계정. 프로필이 이미 비워져 있어 되살리지 않는다. */
  deleting: boolean;
}

// BR-1: 로그인 직후 users 문서가 반드시 존재해야 한다. 없으면 자동 생성.
// 이름의 기준은 Firestore 다. Auth 의 이름은 가입할 때 값이라 문서에 이름이 없을 때만 채운다.
export async function ensureUserDoc(uid: string, displayName: string): Promise<Account> {
  const ref = doc(db, 'users', uid);
  const snap = await getDocFromServer(ref);
  const user = snap.data();
  if (user?.deletionRequestedAt != null) return { name: '', coupleId: null, deleting: true };
  const name = String(user?.displayName ?? '').trim() || displayName.trim();
  if (!snap.exists()) await setDoc(ref, { id: uid, displayName: name, coupleId: null });
  else if (name && !String(user?.displayName ?? '').trim()) await setDoc(ref, { displayName: name }, { merge: true });
  return { name, coupleId: (user?.coupleId as string | null | undefined) ?? null, deleting: false };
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

export interface Invite {
  code: string;
  expiresAt: Date;
  /** 상대가 들어올 커플 문서. 이것을 구독해 연결된 순간을 안다. */
  coupleId: string;
}

// BR-2, BR-3: 6자리 코드 발급. 남아 있는 이전 코드만 트랜잭션에서 삭제.
export async function createInvite(uid: string): Promise<Invite> {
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

/** BR-3: 만들어 둔 코드. 만료됐어도 돌려준다(화면이 만료를 알린다). 쓴 코드와 앞 연결의 코드는 없는 것으로 본다. */
export async function myInvite(uid: string): Promise<Invite | null> {
  const { coupleId, activeInviteCode: code } = (await getDocFromServer(doc(db, 'users', uid))).data() ?? {};
  if (!coupleId || !code) return null;
  const invitation = (await getDocFromServer(doc(db, 'invitations', code))).data();
  if (invitation?.coupleId !== coupleId || invitation?.createdBy !== uid || invitation?.usedBy) return null;
  return { code, coupleId, expiresAt: tsToDate(invitation.expiresAt) };
}

interface Invitation {
  coupleId: string;
  createdBy: string;
  expiresAt: { toMillis(): number };
  usedBy?: string;
}

/** 쓸 수 있는 초대인지. 아니면 까닭을 담아 던진다. */
function checkInvitation(uid: string, invitation: Invitation | undefined): Invitation {
  if (!invitation || invitation.usedBy) throw new JoinError('not_found');
  if (invitation.expiresAt.toMillis() < Date.now()) throw new JoinError('expired');
  if (invitation.createdBy === uid) throw new JoinError('self');
  return invitation;
}

/** 합류할 수 있는 커플인지. 멤버는 초대한 한 사람뿐이어야 한다. */
function checkInviter(couple: { status?: string; memberIds?: string[] } | undefined): string[] {
  if (couple?.status !== 'active' || !couple.memberIds) throw new JoinError('not_found');
  if (couple.memberIds.length >= 2) throw new JoinError('couple_full');
  return couple.memberIds;
}

/**
 * 새 연결을 위해 앞의 것을 놓는다. 끊긴 연결은 잊고(BR-D4), 혼자 기다리던 내 초대는 거둔다(BR-11).
 * 그사이 상대가 내 코드로 들어왔다면 그 연결을 지킨다.
 */
async function letGo(uid: string): Promise<void> {
  await runTransaction(db, async tx => {
    const userRef = doc(db, 'users', uid);
    const user = (await tx.get(userRef)).data();
    if (!user?.coupleId) return;
    const coupleRef = doc(db, 'couples', user.coupleId);
    const couple = (await tx.get(coupleRef)).data();
    if (couple?.status === 'active') {
      if (couple.memberIds.length !== 1) throw new JoinError('already_joined'); // BR-7
      const inviteRef = user.activeInviteCode ? doc(db, 'invitations', user.activeInviteCode) : null;
      const invitation = inviteRef ? await tx.get(inviteRef) : null;
      if (inviteRef && invitation?.exists()) tx.delete(inviteRef);
      tx.update(coupleRef, { status: 'disconnected', disconnectedAt: serverTimestamp(), disconnectedBy: uid });
    }
    tx.update(userRef, { coupleId: null });
  });
}

// BR-4~8: 코드 입력 후 커플 연결. 실패 시 JoinError.
// 코드를 먼저 확인하고 나서 앞의 연결을 놓는다. 틀린 코드 때문에 되돌릴 수 없게 되면 안 된다.
// 트랜잭션: couples + users 업데이트만 원자적 처리.
// 초대 코드 삭제는 트랜잭션 완료 후 별도 deleteDoc (getAfter 교차오염 회피, ADR-020).
export async function joinByCode(uid: string, code: string): Promise<{ coupleId: string }> {
  const invDocRef = doc(db, 'invitations', code);
  const found = checkInvitation(uid, (await getDocFromServer(invDocRef)).data() as Invitation | undefined);
  checkInviter((await getDocFromServer(doc(db, 'couples', found.coupleId))).data());
  await letGo(uid);

  const coupleId = await runTransaction(db, async (tx) => {
    const invitation = checkInvitation(uid, (await tx.get(invDocRef)).data() as Invitation | undefined);
    const userRef = doc(db, 'users', uid);
    if ((await tx.get(userRef)).data()?.coupleId) throw new JoinError('already_joined');
    const coupleRef = doc(db, 'couples', invitation.coupleId);
    const memberIds = checkInviter((await tx.get(coupleRef)).data());

    tx.update(coupleRef, { memberIds: [...memberIds, uid] });
    tx.update(userRef, { coupleId: invitation.coupleId });
    tx.update(invDocRef, { usedBy: uid });
    return invitation.coupleId;
  });
  // 트랜잭션 완료 후 초대 코드 삭제: invitations.usedBy == uid 조건으로 허용.
  await deleteDoc(invDocRef).catch(() => {
    // 연결은 이미 완료됐다. 사용 표시된 코드는 재사용할 수 없고 TTL이 정리한다.
  });
  return { coupleId };
}

export function subscribeCouple(coupleId: string, cb: (couple: Couple) => void, onError?: (error: Error) => void): () => void {
  return onSnapshot(doc(db, 'couples', coupleId), (snap) => {
    if (snap.exists()) cb({ id: snap.id, ...snap.data() } as Couple);
  }, error => onError?.(error));
}

export type { Connection, Ended } from './connection';
export { readConnection } from './connection';
export { disconnectCouple, restoreCouple } from './disconnect';
export type { Couple, JoinError, JoinErrorReason } from './types';
