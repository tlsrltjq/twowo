import type { QueryDocumentSnapshot } from 'firebase/firestore';
import { useCallback, useEffect, useRef, useState } from 'react';

import { steadily } from '../../core/utils/firestore';
import { useBackOnline } from '../../core/utils/useOffline';
import { appendOlder, ChatHistory, mergeLive, withHeart } from './history';
import { ChatPage, fetchBackTo, fetchOlderMessages, Message, setHeart, subscribeMessages } from './index';

/** offline: 서버와 한 번도 맞춰 보지 못해 대화가 있는지 모르는 상태 */
export type ChatStatus = 'loading' | 'ready' | 'offline' | 'error';

const NOTHING: Message[] = [];

export function useChatMessages(coupleId: string | null) {
  const [history, setHistory] = useState<ChatHistory | null>(null);
  const [status, setStatus] = useState<ChatStatus>('loading');
  const [older, setOlder] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [attempt, setAttempt] = useState(0);
  const latest = useRef<ChatHistory | null>(null);
  /** 이어 읽는 중이면 끝날 때 풀린다 */
  const reading = useRef<Promise<void> | null>(null);

  const update = useCallback((next: ChatHistory | null) => {
    latest.current = next;
    setHistory(next);
  }, []);

  useEffect(() => {
    update(null);
    setStatus('loading');
    setOlder('idle');
    if (!coupleId) return;
    return subscribeMessages(coupleId, page => {
      if (page.fromCache && page.messages.length === 0) {
        if (!latest.current) setStatus('offline');
        return;
      }
      update(mergeLive(latest.current, page));
      setStatus('ready');
    }, () => setStatus('error'));
  }, [coupleId, attempt, update]);

  /** 읽어 둔 끝에 이어 붙인다. 붙이지 않았으면 false, 읽지 못하면 던진다. */
  const extend = useCallback(async (read: (cursor: QueryDocumentSnapshot) => Promise<ChatPage | null>): Promise<boolean> => {
    const from = latest.current;
    const cursor = from?.cursor;
    if (!from?.hasMore || !cursor) return false;
    if (from.fromCache) throw new Error('아직 서버와 맞춰 보지 못한 대화입니다'); // 이어지면 실시간 구독이 채운다
    let done = () => {};
    reading.current = new Promise(ok => { done = ok; });
    setOlder('loading');
    try {
      const page = await steadily(() => read(cursor));
      setOlder('idle');
      // 그사이 목록이 새로 시작됐으면 이어 붙일 자리가 아니다.
      if (!page || latest.current?.cursor !== cursor) return false;
      update(appendOlder(latest.current, page));
      return true;
    } catch (error) {
      setOlder('failed');
      throw error;
    } finally {
      reading.current = null;
      done();
    }
  }, [update]);

  const readOlder = useCallback(() => {
    if (!reading.current) extend(cursor => fetchOlderMessages(coupleId!, cursor)).catch(() => {}); // 맨 위에 다시 불러오기가 나온다
  }, [coupleId, extend]);
  useBackOnline(() => { if (older === 'failed') readOlder(); });
  /** 맨 위에 닿았을 때. 읽지 못한 뒤에는 부르지 않는다. 실패한 줄이 나오며 목록이 길어져 다시 닿은 것으로 치기 때문이다. */
  const loadOlder = useCallback(() => { if (older !== 'failed') readOlder(); }, [older, readOlder]);

  /** 그 말이 있는 데까지 이어 읽는다. 대화에 있게 됐으면 true, 너무 멀면 false, 읽지 못하면 던진다. */
  const reach = useCallback(async ({ id, createdAt }: Message): Promise<boolean> => {
    await reading.current;
    if (latest.current?.messages.some(m => m.id === id)) return true;
    return createdAt !== null && extend(cursor => fetchBackTo(coupleId!, cursor, createdAt));
  }, [coupleId, extend]);

  /** 누르는 즉시 바뀌고, 저장하지 못하면 되돌린 뒤 던진다. */
  const toggleHeart = useCallback(async (message: Message, uid: string): Promise<void> => {
    const on = !message.hearts.includes(uid);
    const show = (hearted: boolean) => { if (latest.current) update(withHeart(latest.current, message.id, uid, hearted)); };
    show(on);
    try { await setHeart(coupleId!, message.id, uid, on); }
    catch (error) { show(!on); throw error; }
  }, [coupleId, update]);

  const retry = useCallback(() => setAttempt(n => n + 1), []);

  return {
    messages: history?.messages ?? NOTHING, hasMore: history?.hasMore ?? false, partial: history?.fromCache ?? false,
    status, older, loadOlder, retryOlder: readOlder, reach, toggleHeart, retry,
  };
}
