import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { markChatRead, subscribeUnread, UnreadChat } from './index';

/** 안 읽은 메시지 수. 채팅을 보고 있는 동안 온 말은 바로 읽음으로 남긴다. */
export function useUnreadChat(coupleId: string | null, uid: string | null, viewing: boolean): number {
  const [unread, setUnread] = useState<UnreadChat | null>(null);
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const latest = unread?.latest ?? null;

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    setUnread(null);
    if (!coupleId || !uid) return;
    return subscribeUnread(coupleId, uid, setUnread);
  }, [coupleId, uid]);

  useEffect(() => {
    if (!coupleId || !uid || !viewing || !active || !latest) return;
    // 실패하면 배지가 남을 뿐이라 알리지 않는다. 다음 말이 오거나 다시 들어올 때 또 쓴다.
    markChatRead(coupleId, uid, latest).catch(() => {});
  }, [coupleId, uid, viewing, active, latest]);

  return viewing ? 0 : unread?.count ?? 0;
}
