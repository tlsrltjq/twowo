/**
 * 채팅의 하트·읽음·고정한 말까지 이어 읽기. 실제 규칙과 함께 본다.
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, Firestore, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

import { clearAll, first } from './fixtures/live';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; } }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn(async () => ({ base64: 'QUJD', width: 10, height: 10 })) }));
import { ChatPage, fetchBackTo, HEART, markChatRead, Message, pinMessage, sendImageMessage, sendMessage, setHeart, subscribeMessage, subscribeMessages, subscribeReadUpTo } from '../../features/chat';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
const T0 = Date.parse('2026-12-01T00:00:00Z');
let env: RulesTestEnvironment;
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const raw = (work: (db: Firestore) => Promise<unknown>) => env.withSecurityRulesDisabled(async ctx => { await work(ctx.firestore() as unknown as Firestore); });
const at = (n: number) => Timestamp.fromMillis(T0 + n * 1000);
const message = (db: Firestore, id: string) => doc(db, 'couples/pair/messages', id);

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});
beforeEach(async () => {
  await clearAll(env);
  await raw(async db => {
    for (const uid of ['a', 'b']) await setDoc(doc(db, 'users', uid), { id: uid, coupleId: 'pair' });
    await setDoc(doc(db, 'users/x'), { id: 'x', coupleId: 'other' });
    await setDoc(doc(db, 'couples/pair'), { memberIds: ['a', 'b'], status: 'active', createdAt: Timestamp.now() });
    await setDoc(doc(db, 'couples/other'), { memberIds: ['x'], status: 'active', createdAt: Timestamp.now() });
    await setDoc(message(db, 'm1'), { senderId: 'b', text: '칼국수 어때', createdAt: at(1) });
  });
  currentDb = as('a');
});
afterAll(async () => { await env.cleanup(); });

describe('[chat BR-12] 하트', () => {
  it('누구의 말에나 자기 하트를 남기고 거둔다', async () => {
    await assertSucceeds(setHeart('pair', 'm1', 'a', true));
    currentDb = as('b');
    await assertSucceeds(setHeart('pair', 'm1', 'b', true));
    const seen = await first<Message | null>(next => subscribeMessage('pair', 'm1', next));
    expect(seen!.hearts.sort()).toEqual(['a', 'b']);
    currentDb = as('a');
    await assertSucceeds(setHeart('pair', 'm1', 'a', false));
    expect((await getDoc(message(currentDb, 'm1'))).data()!.reactions).toEqual({ b: HEART });
  });

  it('상대의 하트를 대신 남기거나 거두지 못하고, 다른 커플은 남기지 못한다', async () => {
    await raw(db => updateDoc(message(db, 'm1'), { reactions: { b: HEART } }));
    await assertFails(setHeart('pair', 'm1', 'b', false));
    await assertFails(updateDoc(message(currentDb, 'm1'), { reactions: {} }));
    await assertFails(updateDoc(message(currentDb, 'm1'), { reactions: { a: HEART } }));
    currentDb = as('x');
    await assertFails(setHeart('pair', 'm1', 'x', true));
  });

  it('하트를 핑계로 말을 고치거나 긴 글을 넣지 못한다', async () => {
    await assertFails(updateDoc(message(currentDb, 'm1'), { 'reactions.a': HEART, text: '고친 말' }));
    await assertFails(updateDoc(message(currentDb, 'm1'), { 'reactions.a': '하트가 아닌 긴 글' }));
    await assertFails(updateDoc(message(currentDb, 'm1'), { 'reactions.a': 1 }));
    await assertFails(updateDoc(message(currentDb, 'm1'), { reactions: 'a' }));
    await assertFails(deleteDoc(message(currentDb, 'm1')));
  });

  it('보낼 때 하트를 미리 붙이지 못한다', async () => {
    const messages = collection(currentDb, 'couples/pair/messages');
    await assertFails(addDoc(messages, { senderId: 'a', text: '안녕', createdAt: serverTimestamp(), reactions: { b: HEART } }));
    await assertSucceeds(addDoc(messages, { senderId: 'a', text: '안녕', createdAt: serverTimestamp() }));
  });
});

describe('[chat BR-6] 작은 사진', () => {
  it('사진 메시지에 목록용 작은 사진을 함께 넣고, 지나치게 큰 것은 거절한다', async () => {
    await sendImageMessage('pair', 'a', { uri: 'file:///one.jpg', width: 40, height: 30 }, 'photo-1');
    const sent = (await getDoc(message(currentDb, 'photo-1'))).data()!;
    expect(sent.thumb).toBe('data:image/jpeg;base64,QUJD');
    expect(sent.imageUrl).toMatch(/^fsphoto:pair\//);
    await assertFails(setDoc(message(currentDb, 'photo-2'), { senderId: 'a', text: '', imageUrl: sent.imageUrl, thumb: 'A'.repeat(130_001), createdAt: at(3) }));
  });
});

describe('[chat BR-11] 읽음', () => {
  it('상대가 어디까지 읽었는지 안다', async () => {
    const seen: (Date | null)[] = [];
    const stop = subscribeReadUpTo('pair', 'b', next => seen.push(next));
    try {
      while (seen.length === 0) await new Promise(r => setTimeout(r, 20));
      expect(seen.at(-1)).toBeNull();
      currentDb = as('b');
      await markChatRead('pair', 'b', at(5));
      while (seen.at(-1) === null) await new Promise(r => setTimeout(r, 20));
      expect(seen.at(-1)).toEqual(at(5).toDate());
    } finally { stop(); }
  });
});

describe('[chat BR-13] 고정한 말로 가기', () => {
  const fill = (count: number) => raw(async db => {
    for (let from = 0; from < count; from += 400) {
      const batch = writeBatch(db);
      for (let i = from; i < Math.min(from + 400, count); i++) batch.set(message(db, `n${String(i).padStart(4, '0')}`), { senderId: 'b', text: `말 ${i}`, createdAt: at(10 + i) });
      await batch.commit();
    }
  });
  const newest = async () => first<ChatPage>(next => subscribeMessages('pair', page => { if (!page.fromCache) next(page); }));

  it('읽어 둔 끝에서 그 말까지를 빠짐없이 한 번에 읽는다', async () => {
    await fill(180);
    const page = await newest();
    expect(page.messages.at(-1)!.text).toBe('말 130');
    const more = (await fetchBackTo('pair', page.cursor!, at(1).toDate()))!;
    expect(more.messages).toHaveLength(131);
    expect(more.messages[0]!.text).toBe('말 129');
    expect(more.messages.at(-1)!.id).toBe('m1');
    expect(more.hasMore).toBe(true);
  });

  it('500개보다 멀면 읽지 않고 멀다고 알린다', async () => {
    await fill(560);
    expect(await fetchBackTo('pair', (await newest()).cursor!, at(1).toDate())).toBeNull();
  });

  it('두 사람이 함께 보는 하나를 고정하고 푼다', async () => {
    await pinMessage('pair', 'm1');
    expect((await getDoc(doc(as('b'), 'couples/pair'))).data()!.pinnedMessageId).toBe('m1');
    currentDb = as('b');
    await pinMessage('pair', null);
    expect((await getDoc(doc(as('a'), 'couples/pair'))).data()!.pinnedMessageId).toBeNull();
    await assertFails(pinMessage('pair', 'none'));
  });

  it('막 보낸 말도 바로 고정할 수 있다', async () => {
    await sendMessage('pair', 'a', '토요일 두 시 정문 앞');
    const [latest] = (await newest()).messages;
    await assertSucceeds(pinMessage('pair', latest!.id));
  });
});
