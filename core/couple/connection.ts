import { doc, getDocFromServer } from 'firebase/firestore';

import { db } from '../config/firebase';

/** 끊긴 연결. 되돌리거나 새로 연결할 때까지 users.coupleId 에 그대로 남아 있다. */
export interface Ended {
  coupleId: string;
  /** 끊은 사람 */
  by: string | null;
}

export interface Connection {
  coupleId: string | null;
  ended: Ended | null;
}

const NONE: Connection = { coupleId: null, ended: null };

/** 지금 이어진 연결이나 끊긴 연결. 묻기만 하고 고치지 않는다. 여기서 끊긴 연결을 지우면 되돌릴 수 없게 된다. */
export async function readConnection(coupleId: string | null): Promise<Connection> {
  if (!coupleId) return NONE;
  const couple = (await getDocFromServer(doc(db, 'couples', coupleId))).data();
  if (couple?.memberIds?.length !== 2) return NONE; // BR-10: 초대를 만들고 혼자 기다리는 중
  if (couple.status === 'active') return { coupleId, ended: null };
  return { coupleId: null, ended: { coupleId, by: couple.disconnectedBy ?? null } };
}
