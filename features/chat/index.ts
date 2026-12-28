import {
  collection,
  deleteField,
  doc,
  DocumentSnapshot,
  getCountFromServer,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

import { db } from '../../core/config/firebase';
import { listenDoc, readEach } from '../../core/firestore-hooks/listen';
import { encodeJpeg, makePhotoWrite, toDataUrl } from '../../core/photos';
import { transact } from '../../core/utils/transact';
import type { ChatPage, Message } from './types';

export type { ChatPage, Message };

export const TEXT_MAX = 1000;
export const CHAT_PAGE_SIZE = 50;
/** 고정한 말로 갈 때 한 번에 이어 읽는 가장 많은 수 */
export const REACH_LIMIT = 500;
/** 지금 쓰는 반응은 하나뿐이다. 글자 그대로 저장한다. */
export const HEART = '❤️';
const UNREAD_LIMIT = 10;

const messagesOf = (coupleId: string) => collection(db, 'couples', coupleId, 'messages');
const messageRef = (coupleId: string, id: string) => doc(db, `couples/${coupleId}/messages`, id);

function toMessage(d: DocumentSnapshot): Message {
  // 보내는 중인 말도 바로 시각과 날짜 구분선이 나오도록 추정값을 쓴다.
  const data = d.data({ serverTimestamps: 'estimate' })!;
  const reactions = (data.reactions ?? {}) as Record<string, unknown>;
  // 하트를 저장하는 중인 것과 헷갈리지 않게, 서버 시각이 아직 없는 것만 보내는 중으로 본다.
  const pending = d.metadata.hasPendingWrites && d.data()?.createdAt == null;
  return {
    id: d.id,
    senderId: data.senderId as string,
    text: data.text as string,
    ...(data.imageUrl ? { imageUrl: data.imageUrl as string } : {}),
    ...(data.thumb ? { thumb: data.thumb as string } : {}),
    createdAt: data.createdAt?.toDate() ?? null,
    hearts: Object.keys(reactions).filter(uid => reactions[uid] === HEART),
    ...(pending ? { pending: true } : {}),
  };
}

function toPage(docs: QueryDocumentSnapshot[], fromCache: boolean): ChatPage {
  return {
    messages: readEach(docs, toMessage),
    cursor: docs[docs.length - 1] ?? null,
    hasMore: fromCache || docs.length === CHAT_PAGE_SIZE,
    fromCache,
  };
}

/**
 * 최신 50개를 실시간으로 구독한다. 그 앞의 대화는 fetchOlderMessages 로 이어서 불러온다.
 * 처음에는 이 기기에 남은 몇 개만 먼저 올 수 있다(안 읽은 수를 세느라 읽어 둔 새 말). 그것을 대화 전체로 여기지 않도록
 * 서버와 맞춰 볼 때까지 fromCache 로 알리고, 내용이 그대로여도 맞춰 본 순간에 한 번 더 알린다.
 */
export function subscribeMessages(
  coupleId: string,
  cb: (page: ChatPage) => void,
  onError?: (error: Error) => void,
): () => void {
  const q = query(messagesOf(coupleId), orderBy('createdAt', 'desc'), limit(CHAT_PAGE_SIZE));
  let [told, synced] = [false, false];
  return onSnapshot(q, { includeMetadataChanges: true }, snap => {
    const justSynced = !synced && !snap.metadata.fromCache;
    if (told && !justSynced && snap.docChanges().length === 0) return; // 저장 상태만 바뀜
    told = true;
    synced ||= justSynced;
    cb(toPage(snap.docs, !synced));
  }, error => onError?.(error));
}

/** cursor 보다 오래된 50개. 오프라인이면 빈 결과로 끝나지 않고 실패한다. */
export async function fetchOlderMessages(coupleId: string, cursor: QueryDocumentSnapshot): Promise<ChatPage> {
  const snap = await getDocsFromServer(query(messagesOf(coupleId), orderBy('createdAt', 'desc'), startAfter(cursor), limit(CHAT_PAGE_SIZE)));
  return toPage(snap.docs, false);
}

/** cursor 앞부터 at 에 보낸 말까지를 한 번에 읽는다. REACH_LIMIT 보다 멀면 읽지 않고 null */
export async function fetchBackTo(coupleId: string, cursor: QueryDocumentSnapshot, at: Date): Promise<ChatPage | null> {
  const since = where('createdAt', '>=', Timestamp.fromDate(at));
  // 세는 쿼리는 문서로 된 커서를 받지 않아 시각으로 끊는다.
  const { count } = (await getCountFromServer(query(messagesOf(coupleId), since, where('createdAt', '<', cursor.data().createdAt)))).data();
  if (count > REACH_LIMIT) return null;
  const snap = await getDocsFromServer(query(messagesOf(coupleId), since, orderBy('createdAt', 'desc'), startAfter(cursor)));
  return { ...toPage(snap.docs, false), hasMore: true };
}

/** 말 하나. 고정한 말은 읽어 둔 대화 밖에 있을 때가 많다. 없으면 null */
export function subscribeMessage(coupleId: string, id: string, next: (message: Message | null) => void, fail?: (e: Error) => void): () => void {
  return listenDoc(messageRef(coupleId, id), toMessage, next, fail);
}

/** 새 말의 ID. 보내지 못한 것을 같은 ID 로 다시 보내면 둘이 되지 않는다. */
export const newMessageId = (coupleId: string): string => doc(messagesOf(coupleId)).id;

/** 서버가 받으면 끝난다. 오프라인이면 기기에서 대기하다가 연결될 때 보낸다. */
export async function sendMessage(coupleId: string, senderId: string, text: string, id = newMessageId(coupleId)): Promise<void> {
  if (text.length > TEXT_MAX) throw new Error(`텍스트는 최대 ${TEXT_MAX}자입니다`);
  await setDoc(messageRef(coupleId, id), { senderId, text: text.trim(), createdAt: serverTimestamp() });
}

export interface PhotoToSend { uri: string; width?: number; height?: number }

/** 원본과 메시지를 한 번에 저장한다. 대화에는 메시지에 든 작은 사진만 그리고, 원본은 크게 볼 때 읽는다. */
export async function sendImageMessage(
  coupleId: string,
  senderId: string,
  { uri, width, height }: PhotoToSend,
  operationId?: string,
): Promise<void> {
  if (operationId && !/^[A-Za-z0-9_-]{1,120}$/.test(operationId)) throw new Error('잘못된 작업 ID입니다');
  const [large, small] = await Promise.all([
    encodeJpeg(uri, { maxSide: 1080, quality: 0.7, width, height }),
    encodeJpeg(uri, { maxSide: 480, quality: 0.5, maxChars: 80_000, width, height }),
  ]);
  const msgRef = messageRef(coupleId, operationId ?? newMessageId(coupleId));
  const photo = makePhotoWrite(coupleId, senderId, large);
  await transact(async tx => {
    const existing = await tx.get(msgRef);
    if (existing.exists()) {
      if (existing.data().senderId !== senderId) throw new Error('다른 사람의 전송 ID입니다');
      return;
    }
    await tx.set(photo.ref, photo.data);
    await tx.set(msgRef, { senderId, text: '', imageUrl: photo.url, thumb: toDataUrl(small.base64), createdAt: serverTimestamp() });
  });
}

// ─── 하트와 고정 ──────────────────────────────────────────────────────────────

/** 하트를 남기거나 거둔다. 끊겨 있으면 이 기기에 먼저 보이고 연결될 때 보낸다. */
export async function setHeart(coupleId: string, messageId: string, uid: string, on: boolean): Promise<void> {
  await updateDoc(messageRef(coupleId, messageId), { [`reactions.${uid}`]: on ? HEART : deleteField() });
}

/** 대화 위에 고정하는 말은 하나다. 새로 고정하면 앞의 것이 풀린다. null 이면 푼다. */
export async function pinMessage(coupleId: string, messageId: string | null): Promise<void> {
  await updateDoc(doc(db, 'couples', coupleId), { pinnedMessageId: messageId });
}

// ─── 읽은 시각과 안 읽은 수 ───────────────────────────────────────────────────

// couples/{coupleId}/readStates/{uid} — 본인만 쓰고 두 사람이 읽는다.
const readStateRef = (coupleId: string, uid: string) => doc(db, `couples/${coupleId}/readStates`, uid);

/** readUpTo 는 마지막으로 읽은 상대 메시지의 시각이다. */
export async function markChatRead(coupleId: string, uid: string, readUpTo: Timestamp): Promise<void> {
  await setDoc(readStateRef(coupleId, uid), { chatReadAt: readUpTo });
}

/** 상대가 어디까지 읽었는지: 상대가 마지막으로 읽은 내 말의 시각. 아직 읽은 적이 없으면 null */
export function subscribeReadUpTo(coupleId: string, partnerUid: string, next: (at: Date | null) => void, fail?: (e: Error) => void): () => void {
  return listenDoc(readStateRef(coupleId, partnerUid), snap => (snap.data()!.chatReadAt as Timestamp).toDate(), next, fail);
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

  const stopReadState = listenDoc(readStateRef(coupleId, uid), snap => snap.data()!.chatReadAt as Timestamp, saved => {
    const readAt = saved ?? Timestamp.fromMillis(0);
    // 읽은 시각은 뒤로 가지 않는다. 쓰기 직후 문서가 잠깐 없는 것처럼 오는 경우를 걸러 낸다.
    if (since && readAt.valueOf() <= since.valueOf()) return;
    since = readAt;
    stopMessages?.();
    stopMessages = onSnapshot(
      query(messagesOf(coupleId), where('createdAt', '>', readAt), orderBy('createdAt', 'desc'), limit(UNREAD_LIMIT)),
      messages => {
        const unread = messages.docs.filter(d => d.data().senderId !== uid);
        cb({ count: unread.length, latest: (unread[0]?.data().createdAt as Timestamp | undefined) ?? null });
      },
      () => cb(NOTHING_UNREAD),
    );
  }, () => cb(NOTHING_UNREAD));

  return () => { stopReadState(); stopMessages?.(); };
}
