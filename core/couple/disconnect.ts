import { deleteField, doc, runTransaction, serverTimestamp } from 'firebase/firestore';

import { db } from '../config/firebase';

/**
 * BR-D1: 끊기는 상태만 바꾼다. 문서와 기록은 지우지 않는다.
 * 트랜잭션이라 인터넷이 없으면 실패한다. 나중에 연결됐을 때 몰래 끊기는 일이 없다.
 */
export async function disconnectCouple(uid: string, coupleId: string): Promise<void> {
  const ref = doc(db, 'couples', coupleId);
  await runTransaction(db, async tx => {
    const couple = await tx.get(ref);
    if (couple.data()?.status !== 'active') return; // 상대가 먼저 끊었다
    tx.update(ref, { status: 'disconnected', disconnectedAt: serverTimestamp(), disconnectedBy: uid });
  });
}

/**
 * BR-D4: 끊은 사람이 되돌린다. 상대가 새 연결을 시작했거나 계정을 지웠으면 서버가 거절한다(permission-denied).
 * 상대의 상태는 끊긴 뒤에 읽을 수 없어 여기서는 알 수 없다.
 */
export async function restoreCouple(uid: string, coupleId: string): Promise<void> {
  const ref = doc(db, 'couples', coupleId);
  await runTransaction(db, async tx => {
    const couple = (await tx.get(ref)).data();
    if (couple?.status === 'active') return;
    if (couple?.disconnectedBy !== uid) throw new Error('되돌릴 수 없는 연결입니다');
    tx.update(ref, { status: 'active', disconnectedAt: deleteField(), disconnectedBy: deleteField() });
  });
}
