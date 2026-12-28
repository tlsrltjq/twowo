import { DocumentReference, runTransaction } from 'firebase/firestore';

import { db } from '../config/firebase';

type Values = Record<string, unknown>;

/** 고치려던 기록이 그 사이 지워졌거나(gone), 만들려던 자리에 상대가 먼저 만들었다(taken). 다시 눌러도 같으므로 화면이 까닭을 말한다. */
export class RecordError extends Error {
  constructor(readonly reason: 'gone' | 'taken') {
    super(reason === 'gone' ? '그 사이 지워진 기록입니다' : '상대가 먼저 만든 기록입니다');
    this.name = 'RecordError';
  }
}

/** 고칠 때 바뀐 칸만 남긴다. 그 사이 상대가 고친 다른 칸을 옛 값으로 덮지 않는다. changed 가 없으면(새로 만들면) 모두 적는다. */
export const onlyChanged = (values: Values, changed: readonly string[] | null): Values =>
  (changed ? Object.fromEntries(Object.entries(values).filter(([key]) => changed.includes(key))) : values);

/**
 * 정해 둔 ID 의 문서를 만들거나 고친다. 답이 끊겨 다시 눌러도 둘이 되지 않는다.
 * first 는 처음 만들 때만 적는 값이다. 고치기만 할 때는 null 을 주고, 그때 문서가 없으면 다시 만들지 않고 던진다.
 */
export async function putDoc(ref: DocumentReference, values: Values, first: Values | null): Promise<void> {
  await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    if (snap.exists()) {
      if (Object.keys(values).length > 0) await tx.update(ref, values);
      return;
    }
    if (!first) throw new RecordError('gone');
    await tx.set(ref, { ...first, ...values });
  });
}
