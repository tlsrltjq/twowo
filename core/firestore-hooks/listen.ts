import { DocumentData, DocumentReference, DocumentSnapshot, onSnapshot, Query, QueryDocumentSnapshot } from 'firebase/firestore';

type Fail = (error: Error) => void;
const ignore: Fail = () => {};

/**
 * 읽지 못하는 기록은 빼고 읽는다. 깨진 값은 보안 규칙이 막지만(ADR-044),
 * 하나가 들어오더라도 앱을 켤 때마다 화면 전체가 멈추는 일은 없어야 한다.
 */
export function readEach<S extends { ref: { path: string } }, T>(docs: S[], map: (snap: S) => T): T[] {
  return docs.flatMap(snap => {
    try { return [map(snap)]; } catch (error) {
      console.error('[firestore] 읽지 못한 기록을 뺐습니다:', snap.ref.path, error);
      return [];
    }
  });
}

/**
 * 쿼리를 구독한다. 인터넷이 없으면 Firestore 는 확인하지 못한 결과도 "비어 있음"으로 알린다.
 * 그런 빈 결과는 넘기지 않고, 서버가 비어 있다고 답했을 때만 빈 배열을 넘긴다.
 */
export function listenQuery<T>(
  q: Query<DocumentData>, map: (snap: QueryDocumentSnapshot<DocumentData>) => T, next: (items: T[]) => void, fail: Fail = ignore,
): () => void {
  let told = false;
  return onSnapshot(q, { includeMetadataChanges: true }, snap => {
    if (snap.docs.length === 0 && snap.metadata.fromCache && !told) return;
    if (told && snap.docChanges().length === 0) return; // 내용은 그대로이고 저장 상태만 바뀜
    told = true;
    next(readEach(snap.docs, map));
  }, fail);
}

/** 문서 하나를 구독한다. 없는 문서는 서버가 없다고 답했을 때만 null 로 넘긴다. */
export function listenDoc<T>(
  ref: DocumentReference<DocumentData>, map: (snap: DocumentSnapshot<DocumentData>) => T, next: (item: T | null) => void, fail: Fail = ignore,
): () => void {
  let last: { exists: boolean; pending: boolean } | null = null;
  return onSnapshot(ref, { includeMetadataChanges: true }, snap => {
    const exists = snap.exists();
    if (!exists && snap.metadata.fromCache && !last) return;
    if (!exists && last && !last.exists) return;
    last = { exists, pending: snap.metadata.hasPendingWrites };
    if (!exists) { next(null); return; }
    const [item] = readEach([snap], map).map(value => ({ value }));
    if (item) next(item.value);
    else fail(new Error('기록을 읽지 못했습니다'));
  }, fail);
}
