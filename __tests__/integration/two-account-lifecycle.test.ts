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
import { createInvite, disconnectCouple, ensureUserDoc, getUserCoupleId, joinByCode } from '../../core/couple';
import { savePhotoData } from '../../core/photos';
import { sendMessage, subscribeMessages } from '../../features/chat';
import { getTodayMood, setTodayMood } from '../../features/mood-share';

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (!authHost) throw new Error('Auth 에뮬레이터가 필요합니다: npm run test:integration:local');
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
const password = 'local-emulator-only';
let env: RulesTestEnvironment;
const clients: { app: FirebaseApp; auth: Auth; db: Firestore; uid: string; email: string }[] = [];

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
    const user = await signUpWithEmail(email, password, name);
    await ensureUserDoc(user.uid, name);
    clients.push({ app, auth, db, uid: user.uid, email });
  }
});
afterAll(async () => {
  for (const client of clients) await deleteApp(client.app);
  await env.clearFirestore(); await env.cleanup();
});

it('두 실제 로컬 계정의 초대·실시간 채팅·일정·컨디션·사진·해제·재로그인·재연결·탈퇴', async () => {
  const alice = select(0);
  const first = await createInvite(alice.uid);
  const renewed = await createInvite(alice.uid);
  const bob = select(1);
  await expect(joinByCode(bob.uid, first.code)).rejects.toMatchObject({ reason: 'not_found' });
  await expect(joinByCode(bob.uid, 'BAD234')).rejects.toMatchObject({ reason: 'not_found' });
  await joinByCode(bob.uid, renewed.code);
  const pair = renewed.coupleId;

  let received: string[] = [];
  const unsubscribe = subscribeMessages(pair, page => { received = page.messages.map(message => message.text); });
  try {
    select(0);
    await sendMessage(pair, alice.uid, 'shared hello');
    const deadline = Date.now() + 5000;
    while (!received.includes('shared hello') && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
    expect(received).toContain('shared hello');
  } finally { unsubscribe(); }
  const event = await createEvent({ coupleId: pair, createdBy: alice.uid, title: 'shared event', type: 'date', date: new Date() });
  await setTodayMood({ coupleId: pair, userId: alice.uid, energy: 4, mood: 'good', canMeet: true });
  const photo = await savePhotoData(pair, alice.uid, { base64: 'QUJD', width: 1, height: 1 });
  const photoPath = `couples/${pair}/photoData/${photo.split('/').pop()}`;

  select(1);
  expect((await getDocs(query(collection(currentDb, 'calendarEvents'), where('coupleId', '==', pair)))).docs.some(d => d.id === event)).toBe(true);
  expect((await getTodayMood(pair, alice.uid))?.mood).toBe('good');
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
  expect(await getUserCoupleId(alice.uid)).toBeNull();
  select(1);
  expect(await getUserCoupleId(bob.uid)).toBeNull();
  const newInvite = await createInvite(bob.uid);
  select(0);
  await joinByCode(alice.uid, newInvite.code);
  expect(newInvite.coupleId).not.toBe(pair);
  await assertFails(getDoc(doc(currentDb, photoPath)));

  // 인증 세션을 버리고 재로그인해 저장된 새 연결을 복구한다.
  await signOut();
  await signInWithEmail(alice.email, password);
  expect(await getUserCoupleId(alice.uid)).toBe(newInvite.coupleId);
  await sendMessage(newInvite.coupleId, alice.uid, 'retained after deletion');
  await expect(deleteAccount('wrong-password')).rejects.toThrow();
  expect((await getDoc(doc(currentDb, 'couples', newInvite.coupleId))).data()?.status).toBe('active');
  await deleteAccount(password);
  await expect(signInWithEmail(alice.email, password)).rejects.toThrow();
  select(1);
  expect(await getUserCoupleId(bob.uid)).toBeNull();
  await assertFails(getDocs(collection(currentDb, 'couples', newInvite.coupleId, 'messages')));
  await env.withSecurityRulesDisabled(async ctx => {
    expect((await getDocs(collection(ctx.firestore(), 'couples', newInvite.coupleId, 'messages'))).size).toBe(1);
    expect((await getDoc(doc(ctx.firestore(), photoPath))).exists()).toBe(true);
  });
}, 30000);
