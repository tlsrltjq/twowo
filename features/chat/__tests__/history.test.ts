import { appendOlder, ChatHistory, mergeLive, withHeart } from '../history';
import type { ChatPage, Message } from '../types';

const msg = (n: number): Message => ({ id: `m${n}`, senderId: 'u2', text: `${n}`, createdAt: new Date(n * 1000), hearts: [] });
/** newest 부터 count 개 (최신순) */
const page = (newest: number, count: number, hasMore: boolean): ChatPage => {
  const messages = Array.from({ length: count }, (_, i) => msg(newest - i));
  return { messages, cursor: { id: `m${newest - count + 1}` } as never, hasMore, fromCache: false };
};
const ids = (h: ChatHistory) => h.messages.map(m => Number(m.id.slice(1)));

describe('[BR-5] 대화 목록 합치기', () => {
  it('첫 결과는 그대로 쓴다', () => {
    const h = mergeLive(null, page(10, 5, true));
    expect(ids(h)).toEqual([10, 9, 8, 7, 6]);
    expect(h.hasMore).toBe(true);
  });

  it('새 말이 와서 창이 밀려도 본 말이 빠지지 않는다', () => {
    let h = mergeLive(null, page(10, 5, true));
    h = appendOlder(h, page(5, 5, false));
    h = mergeLive(h, page(11, 5, true));
    expect(ids(h)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(h.cursor).toEqual({ id: 'm1' });
    expect(h.hasMore).toBe(false);
  });

  it('사이가 비면 창부터 다시 이어 간다', () => {
    let h = mergeLive(null, page(10, 5, true));
    h = appendOlder(h, page(5, 5, false));
    h = mergeLive(h, page(40, 5, true));
    expect(ids(h)).toEqual([40, 39, 38, 37, 36]);
    expect(h.cursor).toEqual({ id: 'm36' });
    expect(h.hasMore).toBe(true);
  });

  it('서버가 거부해 사라진 말은 목록에서도 빠진다', () => {
    let h = mergeLive(null, page(11, 5, true));        // 11 은 보내는 중이던 말
    h = appendOlder(h, page(6, 6, false));
    h = mergeLive(h, page(10, 5, true));
    expect(ids(h)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  });

  it('겹쳐 온 말을 두 번 넣지 않는다', () => {
    const h = appendOlder(mergeLive(null, page(10, 5, true)), page(7, 5, true));
    expect(ids(h)).toEqual([10, 9, 8, 7, 6, 5, 4, 3]);
  });

  it('더 불러온 쪽이 비면 끝으로 표시하고 커서는 그대로 둔다', () => {
    const h = appendOlder(mergeLive(null, page(50, 50, true)), { messages: [], cursor: null, hasMore: false, fromCache: false });
    expect(h.messages).toHaveLength(50);
    expect(h.hasMore).toBe(false);
    expect(h.cursor).toEqual({ id: 'm1' });
  });
});

it('[BR-12] 하트는 고른 말에만, 사람마다 하나씩 남기고 거둔다', () => {
  let h: ChatHistory = mergeLive(null, page(3, 3, false));
  const hearts = () => h.messages.map(m => m.hearts);
  h = withHeart(withHeart(h, 'm2', 'u1', true), 'm2', 'u1', true);
  h = withHeart(h, 'm2', 'u2', true);
  expect(hearts()).toEqual([[], ['u1', 'u2'], []]);
  h = withHeart(h, 'm2', 'u1', false);
  expect(hearts()).toEqual([[], ['u2'], []]);
});
