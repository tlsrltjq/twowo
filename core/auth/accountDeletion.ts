import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';

import { db } from '../config/firebase';

// 비밀번호를 다시 확인한 뒤에 부른다. 연결을 끊고 프로필·푸시 토큰·초대를 한 번에 정리한다.
// 프로필 자리에는 최소 표식만 남긴다. 이미 받은 토큰으로 기록을 보거나 프로필을 되살리지 못하게 하고,
// 이 표식이 있는 사람에게만 자기 것을 찾아 지우는 문이 열린다(eraseMine).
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
