import { doc, Timestamp, updateDoc } from 'firebase/firestore';

import { db } from '../config/firebase';
import { eventDateFromYMD, getTodayKST } from '../utils/date';

/** 사귄 날을 정하거나 고친다. 둘 중 누가 고쳐도 상대 화면에 함께 바뀐다. */
export async function setSince(coupleId: string, ymd: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || ymd > getTodayKST()) throw new Error('사귄 날은 오늘까지만 고를 수 있어요');
  await updateDoc(doc(db, 'couples', coupleId), { anniversaryDate: Timestamp.fromDate(eventDateFromYMD(ymd)) });
}
