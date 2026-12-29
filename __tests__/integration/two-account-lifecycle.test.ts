import { assertFails, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, connectAuthEmulator, getAuth } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, Firestore, getDoc, getDocs, getFirestore, query, where } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentAuth: Auth;
let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get auth() { return currentAuth; }, get db() { return currentDb; } }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn() }));
import { deleteAccount, signInWithEmail, signOut, signUpWithEmail } from '../../core/auth';
import { createEvent, deleteEvent, updateEvent } from '../../core/calendar';
import { createInvite, disconnectCouple, ensureUserDoc, joinByCode } from '../../core/couple';
import { readConnection } from '../../core/couple/connection';
import { savePhotoData } from '../../core/photos';
import { ChatPage, sendMessage, subscribeMessages } from '../../features/chat';
import { getRecentMoods, setTodayMood } from '../../features/mood-share';

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (!authHost) throw new Error('Auth 에뮬레이터가 필요합니다: npm run test:integration:local');
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
const password = 'local-emulator-only';
let env: RulesTestEnvironment;
let clients: { app: FirebaseApp; auth: Auth; db: Firestore; uid: string; email: string }[] = [];
/** 앱을 켤 때처럼 계정과 연결을 확인한다 */
const connectionOf = async (uid: string) => readConnection((await ensureUserDoc(uid, '')).coupleId);

function select(index: number) {
  const client = clients[index]!;
  currentAuth = client.auth;
  currentDb = client.db;
  return client;
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});
// 실패해서 다시 돌릴 때도(fixtures/retry.ts) 계정이 없는 처음 상태에서 시작한다.
beforeEach(async () => {
  await env.clearFirestore();
  await fetch(`http://${authHost}/emulator/v1/projects/demo-coupleapp/accounts`, { method: 'DELETE' });
  for (const name of ['alice', 'bob']) {
    const app = initializeApp({ projectId: 'demo-coupleapp', apiKey: 'local-emulator-only' }, `lifecycle-${name}`);
    const auth = getAuth(app);
    connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
    const db = getFirestore(app);
    connectFirestoreEmulator(db, host!, Number(port));
    currentAuth = auth; currentDb = db;
    const email = `${name}@example.test`;
    const user = await signUpWithEmail(email, password);
    await ensureUserDoc(user.uid, name);
    clients.push({ app, auth, db, uid: user.uid, email });
  }
});
afterEach(async () => {
  for (const client of clients) await deleteApp(client.app);
  clients = [];
});
afterAll(async () => { await env.clearFirestore(); await env.cleanup(); });

it('두 실제 로컬 계정의 초대·실시간 채팅·일정·컨디션·사진·해제·재로그인·재연결·탈퇴', async () => {
  const alice = select(0);
  const first = await createInvite(alice.uid);
  const renewed = await createInvite(alice.uid);
  const bob = select(1);
  await expect(joinByCode(bob.uid, first.code)).rejects.toMatchObject({ reason: 'not_found' });
  await expect(joinByCode(bob.uid, 'BAD234')).rejects.toMatchObject({ reason: 'not_found' });
  await joinByCode(bob.uid, renewed.code);
  const pair = renewed.coupleId;

  let chat: ChatPage | undefined;
  let refused: Error | undefined;
  const unsubscribe = subscribeMessages(pair, page => { chat = page; }, error => { refused = error; });
  const until = async (seen: (page: ChatPage) => boolean) => {
    const deadline = Date.now() + 5000;
    while (!chat || !seen(chat)) {
      if (refused) throw refused;
      if (Date.now() > deadline) throw new Error(`5초 동안 오지 않음. 마지막으로 본 말: ${JSON.stringify(chat?.messages.map(message => message.text))}`);
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  };
  try {
    // 에뮬레이터는 구독을 여는 순간에 저장된 말을 빠뜨리고도 다 보냈다고 답할 때가 있다. 그래서 서버와 맞춰 본 뒤에 보낸다.
    await until(page => !page.fromCache);
    select(0);
    await sendMessage(pair, alice.uid, 'shared hello');
    await until(page => page.messages.some(message => message.text === 'shared hello'));
  } finally { unsubscribe(); }
  const event = await createEvent({ coupleId: pair, createdBy: alice.uid, title: 'shared event', type: 'date', date: new Date() });
  await setTodayMood({ coupleId: pair, userId: alice.uid, mood: 'good', canMeet: true });
  const photo = await savePhotoData(pair, alice.uid, { base64: 'QUJD', width: 1, height: 1 });
  const photoPath = `couples/${pair}/photoData/${photo.split('/').pop()}`;

  select(1);
  expect((await getDocs(query(collection(currentDb, 'calendarEvents'), where('coupleId', '==', pair)))).docs.some(d => d.id === event)).toBe(true);
  expect((await getRecentMoods(pair, alice.uid))[0]?.mood).toBe('good');
  expect((await getDoc(doc(currentDb, photoPath))).data()?.data).toBe('QUJD');
  await updateEvent(event, { title: 'updated by partner' });
  select(0);
  expect((await getDoc(doc(currentDb, 'calendarEvents', event))).data()?.title).toBe('updated by partner');
  await deleteEvent(event);
  expect((await getDoc(doc(bob.db, 'calendarEvents', event))).exists()).toBe(false);
  await assertFails(getDoc(doc(env.authenticatedContext('outsider').firestore(), photoPath)));

  await disconnectCouple(alice.uid, pair);
  await assertFails(getDoc(doc(alice.db, photoPath)));
  await assertFails(getDoc(doc(bob.db, photoPath)));
  const ended = { coupleId: null, ended: { coupleId: pair, by: alice.uid } };
  expect(await connectionOf(alice.uid)).toEqual(ended);
  select(1);
  expect(await connectionOf(bob.uid)).toEqual(ended);
  const newInvite = await createInvite(bob.uid);
  select(0);
  await joinByCode(alice.uid, newInvite.code);
  expect(newInvite.coupleId).not.toBe(pair);
  await assertFails(getDoc(doc(currentDb, photoPath)));

  // 인증 세션을 버리고 재로그인해 저장된 새 연결을 복구한다.
  await signOut();
  await signInWithEmail(alice.email, password);
  expect(await connectionOf(alice.uid)).toEqual({ coupleId: newInvite.coupleId, ended: null });
  await sendMessage(newInvite.coupleId, alice.uid, 'gone with the account');
  select(1);
  await sendMessage(newInvite.coupleId, bob.uid, 'kept after deletion');
  select(0);
  await expect(deleteAccount('wrong-password')).rejects.toThrow();
  expect((await getDoc(doc(currentDb, 'couples', newInvite.coupleId))).data()?.status).toBe('active');
  await deleteAccount(password);
  await expect(signInWithEmail(alice.email, password)).rejects.toThrow();
  select(1);
  expect(await connectionOf(bob.uid)).toEqual({ coupleId: null, ended: { coupleId: newInvite.coupleId, by: alice.uid } });
  await assertFails(getDocs(collection(currentDb, 'couples', newInvite.coupleId, 'messages')));
  await env.withSecurityRulesDisabled(async ctx => {
    // 지난 연결에 남긴 것까지 내 것만 지워진다.
    const left = await getDocs(collection(ctx.firestore(), 'couples', newInvite.coupleId, 'messages'));
    expect(left.docs.map(d => d.data().text)).toEqual(['kept after deletion']);
    expect((await getDocs(collection(ctx.firestore(), 'couples', pair, 'messages'))).empty).toBe(true);
    expect((await getDoc(doc(ctx.firestore(), photoPath))).exists()).toBe(false);
  });
}, 30000);
