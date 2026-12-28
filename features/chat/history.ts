import type { ChatPage, Message } from './types';

export type ChatHistory = Pick<ChatPage, 'messages' | 'cursor' | 'hasMore'>;

/**
 * 실시간 창(최신 50개)을 지금까지 본 목록에 합친다.
 * 새 말이 와서 창이 앞으로 밀려도 이미 본 말은 남기고, 오래 끊겼다 돌아와
 * 창과 목록 사이가 비었으면 창부터 다시 이어 간다.
 */
export function mergeLive(prev: ChatHistory | null, page: ChatPage): ChatHistory {
  const live: ChatHistory = { messages: page.messages, cursor: page.cursor, hasMore: page.hasMore };
  const oldest = page.messages[page.messages.length - 1];
  if (!prev || !page.hasMore || !oldest) return live;
  const joint = prev.messages.findIndex(m => m.id === oldest.id);
  if (joint < 0) return live;
  return { ...prev, messages: [...page.messages, ...prev.messages.slice(joint + 1)] };
}

/** 이전 대화 한 쪽을 뒤에 붙인다. */
export function appendOlder(prev: ChatHistory, page: ChatPage): ChatHistory {
  const known = new Set(prev.messages.map(m => m.id));
  return {
    messages: [...prev.messages, ...page.messages.filter(m => !known.has(m.id))],
    cursor: page.cursor ?? prev.cursor,
    hasMore: page.hasMore,
  };
}

/** 하트만 바꾼다. 실시간 창(최신 50개) 밖의 말은 서버가 알려 주지 않으므로 여기서 바꾼다. */
export function withHeart(prev: ChatHistory, id: string, uid: string, on: boolean): ChatHistory {
  const hearts = (m: Message) => [...m.hearts.filter(u => u !== uid), ...(on ? [uid] : [])];
  return { ...prev, messages: prev.messages.map(m => (m.id === id ? { ...m, hearts: hearts(m) } : m)) };
}
