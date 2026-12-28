/**
 * [regression] 채팅 — 결함 7(이전 대화를 볼 수 없음), 8(안 읽은 수가 틀림)
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, Firestore, getDoc, setDoc, Timestamp, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; } }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn() }));
import { ChatPage, fetchOlderMessages, markChatRead, sendMessage, subscribeMessages, subscribeUnread, UnreadChat } from '../../features/chat';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
let env: RulesTestEnvironment;
let alice: Firestore;
let bob: Firestore;
let mallory: Firestore;

const T0 = Date.parse('2026-12-01T00:00:00Z');

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore() as unknown as Firestore;
    for (const uid of ['alice', 'bob']) await setDoc(doc(db, 'users', uid), { id: uid, coupleId: 'pair' });
    await setDoc(doc(db, 'users', 'mallory'), { id: 'mallory', coupleId: 'other' });
    await setDoc(doc(db, 'couples', 'pair'), { memberIds: ['alice', 'bob'], status: 'active', createdAt: Timestamp.now() });
    await setDoc(doc(db, 'couples', 'other'), { memberIds: ['mallory'], status: 'active', createdAt: Timestamp.now() });
  });
  alice   = env.authenticatedContext('alice').firestore() as unknown as Firestore;
  bob     = env.authenticatedContext('bob').firestore() as unknown as Firestore;
  mallory = env.authenticatedContext('mallory').firestore() as unknown as Firestore;
});
afterAll(async () => { await env.cleanup(); });

/** 1번이 가장 오래된 말. 1초 간격. */
async function seed(count: number, senderId = 'bob', from = 1) {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore() as unknown as Firestore;
    const batch = writeBatch(db);
    for (let i = from; i < from + count; i++) {
      batch.set(doc(db, 'couples/pair/messages', `m${String(i).padStart(4, '0')}`), {
        senderId, text: `말 ${i}`, createdAt: Timestamp.fromMillis(T0 + i * 1000),
      });
    }
    await batch.commit();
  });
}

const until = async (check: () => boolean) => {
  const deadline = Date.now() + 5000;
  while (!check() && Date.now() < deadline) await new Promise(r => setTimeout(r, 20));
  expect(check()).toBe(true);
};

describe('[regression] 이전 대화 불러오기', () => {
  it('[BR-5] 최신 50개 다음을 50개씩 끝까지 이어서 불러온다', async () => {
    await seed(120);
    currentDb = alice;
    let live: ChatPage | null = null;
    const unsub = subscribeMessages('pair', page => { live = page; });
    try {
      await until(() => live !== null && live.messages.length === 50);
      const first = live!;
      expect(first.messages[0]!.text).toBe('말 120');
      expect(first.messages[49]!.text).toBe('말 71');
      expect(first.hasMore).toBe(true);

      const second = await fetchOlderMessages('pair', first.cursor!);
      expect(second.messages.map(m => m.text)[0]).toBe('말 70');
      expect(second.messages).toHaveLength(50);
      expect(second.hasMore).toBe(true);

      const third = await fetchOlderMessages('pair', second.cursor!);
      expect(third.messages).toHaveLength(20);
      expect(third.messages[19]!.text).toBe('말 1');
      expect(third.hasMore).toBe(false);
    } finally { unsub(); }
  });

  it('[BR-5] 대화가 50개 이하면 더 불러올 것이 없다고 알린다', async () => {
    await seed(3);
    currentDb = alice;
    let live: ChatPage | null = null;
    const unsub = subscribeMessages('pair', page => { live = page; });
    try {
      await until(() => live?.messages.length === 3);
      expect(live!.hasMore).toBe(false);
    } finally { unsub(); }
  });

  it('[BR-10] 읽을 수 없으면 빈 대화가 아니라 오류로 알린다', async () => {
    currentDb = mallory;
    const onPage = jest.fn();
    const onError = jest.fn();
    const unsub = subscribeMessages('pair', onPage, onError);
    try {
      await until(() => onError.mock.calls.length > 0);
      expect(onPage).not.toHaveBeenCalled();
    } finally { unsub(); }
  });
});

describe('[regression] 안 읽은 메시지', () => {
  const watch = () => {
    const seen: { now: UnreadChat | null } = { now: null };
    const stop = subscribeUnread('pair', 'alice', unread => { seen.now = unread; });
    return { seen, stop };
  };

  it('[BR-11] 앱이 꺼져 있던 동안 온 메시지도 센다', async () => {
    await seed(2);
    currentDb = alice;
    await markChatRead('pair', 'alice', Timestamp.fromMillis(T0 + 2000));
    currentDb = bob;
    await sendMessage('pair', 'bob', '꺼져 있던 동안 보낸 말');

    currentDb = alice; // 앱을 새로 켠 것과 같다
    const { seen, stop } = watch();
    try { await until(() => seen.now?.count === 1); } finally { stop(); }
  });

  it('[BR-11] 읽은 뒤에는 0 이고, 그 뒤에 온 것만 다시 센다', async () => {
    currentDb = bob;
    await sendMessage('pair', 'bob', '하나');
    await sendMessage('pair', 'bob', '둘');
    currentDb = alice;
    const { seen, stop } = watch();
    try {
      await until(() => seen.now?.count === 2);
      await markChatRead('pair', 'alice', seen.now!.latest!);
      await until(() => seen.now?.count === 0);
      expect(seen.now!.latest).toBeNull();
      await sendMessage('pair', 'alice', '답장');
      currentDb = bob;
      await sendMessage('pair', 'bob', '셋');
      await until(() => seen.now?.count === 1);
    } finally { stop(); }
  });

  it('[BR-11] 내가 보낸 말은 세지 않는다', async () => {
    currentDb = alice;
    for (let i = 0; i < 12; i++) await sendMessage('pair', 'alice', `내 말 ${i}`);
    currentDb = bob;
    await sendMessage('pair', 'bob', '답장');
    currentDb = alice;
    const { seen, stop } = watch();
    try { await until(() => seen.now?.count === 1); } finally { stop(); }
  });

  it('[BR-11] 읽은 시각은 본인만 쓰고, 연결된 두 사람만 읽는다', async () => {
    const now = Timestamp.fromMillis(T0);
    currentDb = alice;
    await assertSucceeds(markChatRead('pair', 'alice', now));
    await assertFails(markChatRead('pair', 'bob', now));
    await assertFails(markChatRead('pair', 'alice', Timestamp.fromMillis(Date.now() + 3600_000)));
    await assertFails(setDoc(doc(alice, 'couples/pair/readStates', 'alice'), { chatReadAt: now, memo: '다른 값' }));
    await assertSucceeds(getDoc(doc(bob, 'couples/pair/readStates', 'alice')));
    await assertFails(getDoc(doc(mallory, 'couples/pair/readStates', 'alice')));
    currentDb = mallory;
    await assertFails(markChatRead('pair', 'mallory', now));
  });
});
