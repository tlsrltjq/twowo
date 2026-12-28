import { DocumentReference, runTransaction } from 'firebase/firestore';

import { db } from '../config/firebase';

type Values = Record<string, unknown>;

/** 정해 둔 ID 의 문서를 만들거나 고친다. 답이 끊겨 다시 눌러도 둘이 되지 않는다. first 는 처음 만들 때만 적는 값이다. */
export async function putDoc(ref: DocumentReference, values: Values, first: Values): Promise<void> {
  await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists()) await tx.set(ref, { ...first, ...values });
    else if (Object.keys(values).length > 0) await tx.update(ref, values);
  });
}
