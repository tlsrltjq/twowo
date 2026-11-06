import { doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';

import { db } from '../config/firebase';

// 프로필 대신 남기는 최소 표식. 기존 ID 토큰의 접근과 프로필 재생성을 막는다.
export async function isAccountDeletionPending(uid: string): Promise<boolean> {
  const user = await getDoc(doc(db, 'users', uid));
  return user.exists() && user.data().deletionRequestedAt != null;
}

// 재인증 후 호출한다. 기록은 보존하고 계정 프로필·푸시 토큰·현재 초대만 정리한다.
// 모든 읽기를 먼저 수행하고 연결 해제와 개인 정보 정리를 한 번에 커밋한다.
export async function prepareAccountDeletion(uid: string): Promise<void> {
  const userRef = doc(db, 'users', uid);
  await runTransaction(db, async tx => {
    const user = await tx.get(userRef);
    if (user.data()?.deletionRequestedAt != null) return; // 재시도/앱 재시작
    if (!user.exists()) throw new Error('사용자 정보를 불러올 수 없습니다. 다시 로그인해주세요');
    const data = user.data();
    const coupleRef = data.coupleId ? doc(db, 'couples', data.coupleId) : null;
    const couple = coupleRef ? await tx.get(coupleRef) : null;
    const inviteRef = data.activeInviteCode ? doc(db, 'invitations', data.activeInviteCode) : null;
    const invitation = inviteRef ? await tx.get(inviteRef) : null;

    if (coupleRef && couple?.exists() && couple.data().status === 'active') {
      tx.update(coupleRef, { status: 'disconnected', disconnectedAt: serverTimestamp(), disconnectedBy: uid });
    }
    if (inviteRef && invitation?.exists()) tx.delete(inviteRef);
    tx.delete(doc(db, 'userTokens', uid));
    tx.set(userRef, { id: uid, coupleId: null, deletionRequestedAt: serverTimestamp() });
  });
}
