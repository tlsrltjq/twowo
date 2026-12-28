import {
  addDoc,
  collection,
  doc,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  where,
} from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { encodeJpeg, makePhotoWrite } from '../../core/photos';
import type { ChatPage, Message } from './types';

export type { ChatPage, Message };
export type { FailedText, PendingImage } from './types';

export const CHAT_PAGE_SIZE = 50;
const UNREAD_LIMIT = 10;

function toMessage(d: QueryDocumentSnapshot): Message {
  // 보내는 중인 말도 바로 시각과 날짜 구분선이 나오도록 추정값을 쓴다.
  const data = d.data({ serverTimestamps: 'estimate' });
  return {
    id: d.id,
    senderId: data.senderId as string,
    text: data.text as string,
    ...(data.imageUrl ? { imageUrl: data.imageUrl as string } : {}),
    createdAt: data.createdAt?.toDate() ?? null,
    ...(d.metadata.hasPendingWrites ? { pending: true } : {}),
  };
}

function toPage(docs: QueryDocumentSnapshot[], fromCache: boolean): ChatPage {
  return {
    messages: docs.map(toMessage),
    cursor: docs[docs.length - 1] ?? null,
    hasMore: docs.length === CHAT_PAGE_SIZE,
    fromCache,
  };
}

/** 최신 50개를 실시간으로 구독한다. 그 앞의 대화는 fetchOlderMessages 로 이어서 불러온다. */
export function subscribeMessages(
  coupleId: string,
  cb: (page: ChatPage) => void,
  onError?: (error: Error) => void,
): () => void {
  const q = query(
    collection(db, 'couples', coupleId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(CHAT_PAGE_SIZE),
  );
  return onSnapshot(q, snap => cb(toPage(snap.docs, snap.metadata.fromCache)), error => onError?.(error));
}

/** cursor 보다 오래된 50개. 오프라인이면 빈 결과로 끝나지 않고 실패한다. */
export async function fetchOlderMessages(coupleId: string, cursor: QueryDocumentSnapshot): Promise<ChatPage> {
  const snap = await getDocsFromServer(query(
    collection(db, 'couples', coupleId, 'messages'),
    orderBy('createdAt', 'desc'),
    startAfter(cursor),
    limit(CHAT_PAGE_SIZE),
  ));
  return toPage(snap.docs, false);
}

/** 서버가 받으면 끝난다. 오프라인이면 기기에서 대기하다가 연결될 때 보낸다. */
export async function sendMessage(
  coupleId: string,
  senderId: string,
  text: string,
): Promise<void> {
  if (text.length > 1000) throw new Error('텍스트는 최대 1000자입니다');
  await addDoc(collection(db, 'couples', coupleId, 'messages'), {
    senderId,
    text: text.trim(),
    createdAt: serverTimestamp(),
  });
}

export async function sendImageMessage(
  coupleId: string,
  senderId: string,
  localUri: string,
  operationId?: string,
): Promise<void> {
  if (operationId && !/^[A-Za-z0-9_-]{1,120}$/.test(operationId)) throw new Error('잘못된 작업 ID입니다');
  const encoded = await encodeJpeg(localUri, { maxSide: 1080, quality: 0.7 });
  const msgRef = operationId ? doc(db, `couples/${coupleId}/messages`, operationId) : doc(collection(db, `couples/${coupleId}/messages`));
  const photo = makePhotoWrite(coupleId, senderId, encoded);
  await runTransaction(db, async tx => {
    const existing = await tx.get(msgRef);
    if (existing.exists()) {
      if (existing.data().senderId !== senderId) throw new Error('다른 사람의 전송 ID입니다');
      return;
    }
    await tx.set(photo.ref, photo.data);
    await tx.set(msgRef, { senderId, text: '', imageUrl: photo.url, createdAt: serverTimestamp() });
  });
}

// ─── 읽은 시각과 안 읽은 수 ───────────────────────────────────────────────────

// couples/{coupleId}/readStates/{uid} — 본인만 쓰고 두 사람이 읽는다.
const readStateRef = (coupleId: string, uid: string) => doc(db, `couples/${coupleId}/readStates`, uid);

/** readUpTo 는 마지막으로 읽은 상대 메시지의 시각이다. */
export async function markChatRead(coupleId: string, uid: string, readUpTo: Timestamp): Promise<void> {
  await setDoc(readStateRef(coupleId, uid), { chatReadAt: readUpTo });
}

/** latest 는 가장 최근의 안 읽은 메시지 시각. 안 읽은 것이 없으면 null. */
export interface UnreadChat {
  count: number;
  latest: Timestamp | null;
}

const NOTHING_UNREAD: UnreadChat = { count: 0, latest: null };

/**
 * 마지막으로 읽은 시각 뒤에 온 상대 메시지(최대 10).
 * 읽은 시각은 서버에 남으므로 앱이 꺼져 있던 동안 온 메시지도 센다.
 */
export function subscribeUnread(coupleId: string, uid: string, cb: (unread: UnreadChat) => void): () => void {
  let since: Timestamp | null = null;
  let stopMessages: (() => void) | undefined;

  const stopReadState = onSnapshot(readStateRef(coupleId, uid), snap => {
    const readAt = (snap.data()?.chatReadAt as Timestamp | undefined) ?? Timestamp.fromMillis(0);
    // 읽은 시각은 뒤로 가지 않는다. 쓰기 직후 문서가 잠깐 없는 것처럼 오는 경우를 걸러 낸다.
    if (since && readAt.valueOf() <= since.valueOf()) return;
    since = readAt;
    stopMessages?.();
    stopMessages = onSnapshot(
      query(
        collection(db, 'couples', coupleId, 'messages'),
        where('createdAt', '>', readAt),
        orderBy('createdAt', 'desc'),
        limit(UNREAD_LIMIT),
      ),
      messages => {
        const unread = messages.docs.filter(d => d.data().senderId !== uid);
        cb({ count: unread.length, latest: (unread[0]?.data().createdAt as Timestamp | undefined) ?? null });
      },
      () => cb(NOTHING_UNREAD),
    );
  }, () => cb(NOTHING_UNREAD));

  return () => { stopReadState(); stopMessages?.(); };
}
