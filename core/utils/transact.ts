import { runTransaction, Transaction } from 'firebase/firestore';

import { db } from '../config/firebase';

/** 화면이 저장을 그만둔 횟수. 바뀌었으면 그 전에 시작한 트랜잭션은 더 해 보지 않는다. */
let givenUp = 0;
/**
 * 하는 중인 트랜잭션이 스스로 다시 해 보지 않게 한다. 화면이 "저장하지 못했어요"라고 할 때 부른다(useAttempt).
 * SDK 는 끊겨서 실패한 것을 8초쯤 뒤까지 다시 해서, 그사이 고쳐 적어 새로 저장한 것을 옛 글로 덮을 수 있다.
 */
export const stopRetrying = (): void => { givenUp++; };

/**
 * 읽은 값을 보고 고치는 일을 한꺼번에 한다(트랜잭션). 그 사이 상대가 고쳤으면 SDK 가 새로 읽고 다시 한다.
 * 그런데 보안 규칙이 그 문서의 지금 값을 보는 자리(고르기, 뽑기, 이미 지워진 것 지우기)에서는 서버가 "낡았다"가 아니라
 * "안 된다"(permission-denied)고 답하고, SDK 는 거기서 그만둔다. 두 사람이 같은 순간에 누르면 늦은 쪽이 늘 그렇게 된다.
 * 그래서 거절되면 새로 읽고 한 번만 더 해 본다. 정말로 안 되는 일이면 또 거절된다. work 는 여러 번 불려도 괜찮아야 한다.
 */
export async function transact<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
  const begun = givenUp;
  const run = (tx: Transaction) => {
    if (givenUp !== begun) throw new Error('그만둔 저장');
    return work(tx);
  };
  try {
    return await runTransaction(db, run);
  } catch (error) {
    if ((error as { code?: string } | null)?.code !== 'permission-denied') throw error;
    return runTransaction(db, run);
  }
}
