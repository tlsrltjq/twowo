import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, Firestore, getDoc, getDocs, getFirestore, setDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentAuth: Auth;
let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get auth() { return currentAuth; }, get db() { return currentDb; } }));
import { deleteAccount } from '../../core/auth';

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (!authHost) throw new Error('Auth 에뮬레이터가 필요합니다: npm run test:integration:local');
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');

describe('[BR-A1~4] 실제 Auth + Firestore 에뮬레이터 탈퇴', () => {
  let env: RulesTestEnvironment;
  let app: FirebaseApp;
  let uid: string;
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
      host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
    } });
  });
  beforeEach(async () => {
    await env.clearFirestore();
    await fetch(`http://${authHost}/emulator/v1/projects/demo-coupleapp/accounts`, { method: 'DELETE' });
    app = initializeApp({ projectId: 'demo-coupleapp', apiKey: 'local-emulator-only' }, `deletion-${Date.now()}`);
    currentAuth = getAuth(app);
    connectAuthEmulator(currentAuth, `http://${authHost}`, { disableWarnings: true });
    currentDb = getFirestore(app);
    connectFirestoreEmulator(currentDb, host!, Number(port));
    const credential = await createUserWithEmailAndPassword(currentAuth, 'alice@example.test', 'local-test-password');
    uid = credential.user.uid;
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', uid), { id: uid, coupleId: 'pair', displayName: 'Alice' });
      await setDoc(doc(db, 'users', 'partner'), { id: 'partner', coupleId: 'pair' });
      await setDoc(doc(db, 'couples', 'pair'), { memberIds: [uid, 'partner'], status: 'active', createdAt: new Date() });
      await setDoc(doc(db, 'couples/pair/messages', 'mine'), { senderId: uid, text: '내가 한 말' });
      await setDoc(doc(db, 'couples/pair/messages', 'theirs'), { senderId: 'partner', text: '상대가 한 말' });
    });
  });
  afterEach(async () => { await deleteApp(app); });
  afterAll(async () => { await env.clearFirestore(); await env.cleanup(); });

  it('틀린 비밀번호로는 아무것도 바뀌지 않고, 맞으면 계정과 내가 남긴 것만 지운다', async () => {
    await expect(deleteAccount('wrong-password')).rejects.toThrow();
    expect((await getDoc(doc(currentDb, 'couples', 'pair'))).data()?.status).toBe('active');
    expect((await getDocs(collection(currentDb, 'couples/pair/messages'))).size).toBe(2);
    await deleteAccount('local-test-password');
    expect(currentAuth.currentUser).toBeNull();
    await expect(signInWithEmailAndPassword(currentAuth, 'alice@example.test', 'local-test-password')).rejects.toThrow();
    await env.withSecurityRulesDisabled(async ctx => {
      expect((await getDoc(doc(ctx.firestore(), 'users', uid))).data()?.displayName).toBeUndefined();
      expect((await getDoc(doc(ctx.firestore(), 'users', uid))).data()?.deletionRequestedAt).toBeDefined();
      expect((await getDocs(collection(ctx.firestore(), 'couples/pair/messages'))).docs.map(d => d.id)).toEqual(['theirs']);
    });
  });
});
