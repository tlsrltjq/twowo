/** record-export BR-2: 라이트 판의 요청을 보내는 길. 끊기거나 조용하면 unavailable 이 될 503 으로 끝나는지, 다른 요청은 그대로 두는지. */
import { sendLiteOverXhr } from '../liteFetch';

class FakeXhr {
  static last: FakeXhr;
  status = 0; responseText = ''; sent: unknown[] = []; headers: Record<string, string> = {};
  onload = () => {}; onerror = () => {}; abort = jest.fn();
  constructor() { FakeXhr.last = this; }
  open(...args: unknown[]) { this.sent.push(...args); }
  setRequestHeader(name: string, value: string) { this.headers[name.toLowerCase()] = value; }
  send(body: unknown) { this.sent.push(body); }
  answer(status: number, text: string) { this.status = status; this.responseText = text; this.onload(); }
}
const URL = 'https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents:batchGet?key=k';
const others = jest.fn(async (..._: unknown[]) => new Response('{}'));
const before = { fetch: globalThis.fetch, XMLHttpRequest: globalThis.XMLHttpRequest };

beforeEach(() => {
  jest.useFakeTimers();
  others.mockClear();
  Object.assign(globalThis, { fetch: others, XMLHttpRequest: FakeXhr });
  sendLiteOverXhr();
});
afterEach(() => { expect(jest.getTimerCount()).toBe(0); jest.useRealTimers(); Object.assign(globalThis, before); });
const ask = () => fetch(URL, { method: 'POST', headers: { Authorization: 'Bearer t' }, body: '{"documents":[]}' });

it('[BR-2] 물은 것을 그대로 보내고 답을 그대로 돌려준다', async () => {
  const answer = ask();
  expect(FakeXhr.last.sent).toEqual(['POST', URL, '{"documents":[]}']);
  expect(FakeXhr.last.headers).toEqual({ authorization: 'Bearer t' });
  FakeXhr.last.answer(200, '[{"found":"한글"}]');
  expect((await answer).ok).toBe(true);
  expect(await (await answer).json()).toEqual([{ found: '한글' }]);
});

it.each(['documents:runQuery', 'documents/couples/c1:runQuery', 'documents:batchGet?key=k'])('[BR-2] 라이트 판의 읽기는 모두 이 길로 간다: %s', async path => {
  const answer = fetch(`https://firestore.googleapis.com/v1/projects/p/databases/(default)/${path}`, { method: 'POST' });
  FakeXhr.last.answer(200, '[]');
  await answer;
  expect(others).not.toHaveBeenCalled();
});

it('[BR-2] 거절은 까닭과 함께 돌려준다', async () => {
  const answer = ask();
  FakeXhr.last.answer(403, '[{"error":{"message":"Missing or insufficient permissions."}}]');
  expect(await answer).toMatchObject({ ok: false, status: 403 });
});

// Expo 의 fetch 는 답을 받는 도중에 끊기면 끝나지 않는다. iPhone 시뮬레이터에서 8초 끊었다 이어도 2분 동안 멈춰 있었다.
it('[BR-2][regression] 받는 도중에 끊기면 바로 실패로 끝난다', async () => {
  const answer = ask();
  FakeXhr.last.onerror();
  await expect(answer).rejects.toMatchObject({ status: 503 });
});

it.each([500, 502, 504])('[BR-2] 서버가 잠깐 답하지 못한 것(%d)도 끊긴 것으로 친다', async status => {
  const answer = ask();
  FakeXhr.last.answer(status, '<html>Bad Gateway</html>');
  await expect(answer).rejects.toMatchObject({ status: 503 });
});

it('[BR-2][regression] 2분 안에 답이 오지 않으면 요청을 끊고 실패로 끝난다', async () => {
  const failed = jest.fn();
  ask().catch(failed);
  await jest.advanceTimersByTimeAsync(119_000);
  expect(failed).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1_000);
  expect(failed).toHaveBeenCalledWith(expect.objectContaining({ status: 503 }));
  expect(FakeXhr.last.abort).toHaveBeenCalledTimes(1);
});

it('그 밖의 요청은 건드리지 않는다', async () => {
  const init = { method: 'POST' };
  await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=k', init);
  expect(others).toHaveBeenCalledWith('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=k', init);
});
