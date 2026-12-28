import { useCallback, useEffect, useRef, useState } from 'react';

import { appendOlder, ChatHistory, mergeLive } from './history';
import { fetchOlderMessages, subscribeMessages } from './index';

/** offline: 서버와 한 번도 맞춰 보지 못해 대화가 있는지 모르는 상태 */
export type ChatStatus = 'loading' | 'ready' | 'offline' | 'error';

export function useChatMessages(coupleId: string | null) {
  const [history, setHistory] = useState<ChatHistory | null>(null);
  const [status, setStatus] = useState<ChatStatus>('loading');
  const [older, setOlder] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [attempt, setAttempt] = useState(0);
  const latest = useRef<ChatHistory | null>(null);
  const fetching = useRef(false);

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

  const loadOlder = useCallback(async () => {
    const from = latest.current;
    if (!coupleId || !from?.hasMore || !from.cursor || fetching.current) return;
    fetching.current = true;
    setOlder('loading');
    try {
      const page = await fetchOlderMessages(coupleId, from.cursor);
      // 그사이 목록이 새로 시작됐으면 이어 붙일 자리가 아니다.
      if (latest.current?.cursor === from.cursor) update(appendOlder(latest.current, page));
      setOlder('idle');
    } catch {
      setOlder('failed');
    } finally {
      fetching.current = false;
    }
  }, [coupleId, update]);

  const retry = useCallback(() => setAttempt(n => n + 1), []);

  return { messages: history?.messages ?? [], hasMore: history?.hasMore ?? false, status, older, loadOlder, retry };
}
