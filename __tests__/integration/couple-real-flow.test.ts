import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; } }));
const { createInvite, disconnectCouple, ensureCouple, ensureUserDoc, joinByCode, myInvite, readConnection } = require('../../core/couple');
/** 지금 이어진 연결. 끊겼거나 혼자면 null */
const connectedTo = async (uid: string) => (await readConnection((await ensureUserDoc(uid, '')).coupleId)).coupleId;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
let env: RulesTestEnvironment;

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: { host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8') } }); });
afterEach(async () => env.clearFirestore());
afterAll(async () => env.cleanup());

test('two accounts invite, join, disconnect, recover and connect again without deleting old records', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users', 'alice'), { id: 'alice', coupleId: null, displayName: 'Alice' });
    await setDoc(doc(ctx.firestore(), 'users', 'bob'), { id: 'bob', coupleId: null, displayName: 'Bob' });
  });
  const alice = env.authenticatedContext('alice').firestore();
  const bob = env.authenticatedContext('bob').firestore();
  currentDb = alice;
  const invite = await createInvite('alice');
  await expect(joinByCode('alice', invite.code)).rejects.toMatchObject({ reason: 'self' });
  currentDb = bob;
  expect((await joinByCode('bob', invite.code)).coupleId).toBe(invite.coupleId);
  expect(await connectedTo('bob')).toBe(invite.coupleId);
  await expect(joinByCode('bob', 'XXXXXX')).rejects.toMatchObject({ reason: 'not_found' });
  currentDb = alice;
  await expect(createInvite('alice')).rejects.toThrow();
  await disconnectCouple('alice', invite.coupleId);
  expect(await connectedTo('alice')).toBeNull();
  currentDb = bob;
  expect(await connectedTo('bob')).toBeNull();
  currentDb = alice;
  const again = await createInvite('alice');
  expect(again.coupleId).not.toBe(invite.coupleId);
  currentDb = bob;
  expect((await joinByCode('bob', again.code)).coupleId).toBe(again.coupleId);
  expect(await connectedTo('bob')).toBe(again.coupleId);
  await env.withSecurityRulesDisabled(async (ctx) => {
    expect((await getDoc(doc(ctx.firestore(), 'couples', invite.coupleId))).data()?.status).toBe('disconnected');
  });
  await assertFails(updateDoc(doc(env.authenticatedContext('stranger').firestore(), 'couples', again.coupleId), { status: 'disconnected', disconnectedBy: 'stranger' }));
  await assertSucceeds(getDoc(doc(alice, 'couples', again.coupleId)));
});

test('invalid, expired and previously used codes do not connect another user', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const uid of ['alice', 'bob', 'carol']) await setDoc(doc(db, 'users', uid), { id: uid, coupleId: null, displayName: uid });
    await setDoc(doc(db, 'invitations', 'OLD123'), { coupleId: 'missing', createdBy: 'alice', expiresAt: Timestamp.fromDate(new Date(0)) });
  });
  const alice = env.authenticatedContext('alice').firestore();
  const bob = env.authenticatedContext('bob').firestore();
  const carol = env.authenticatedContext('carol').firestore();
  currentDb = alice;
  const invite = await createInvite('alice');
  currentDb = bob;
  await expect(joinByCode('bob', 'ZZZZZZ')).rejects.toMatchObject({ reason: 'not_found' });
  await expect(joinByCode('bob', 'OLD123')).rejects.toMatchObject({ reason: 'expired' });
  await joinByCode('bob', invite.code);
  currentDb = carol;
  await expect(joinByCode('carol', invite.code)).rejects.toMatchObject({ reason: 'not_found' });
  expect(await connectedTo('carol')).toBeNull();
});

test('concurrent initialization for the same account creates one shared couple', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users', 'alice'), { id: 'alice', coupleId: null });
  });
  currentDb = env.authenticatedContext('alice').firestore();
  const [first, second] = await Promise.all([ensureCouple('alice'), ensureCouple('alice')]);
  expect(first.coupleId).toBe(second.coupleId);
  expect((await ensureUserDoc('alice', '')).coupleId).toBe(first.coupleId);
});

test('[BR-10/11] 둘 다 초대를 만들었어도 상대 코드를 넣으면 내 초대를 거두고 연결한다', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    for (const uid of ['alice', 'bob', 'carol']) await setDoc(doc(ctx.firestore(), 'users', uid), { id: uid, coupleId: null, displayName: uid });
  });
  currentDb = env.authenticatedContext('alice').firestore();
  const first = await createInvite('alice');
  expect(await connectedTo('alice')).toBeNull();
  expect(await myInvite('alice')).toMatchObject({ code: first.code, coupleId: first.coupleId });
  currentDb = env.authenticatedContext('bob').firestore();
  const second = await createInvite('bob');
  await expect(joinByCode('bob', 'ZZZZZZ')).rejects.toMatchObject({ reason: 'not_found' });
  expect(await myInvite('bob')).toMatchObject({ code: second.code }); // 틀린 코드로는 내 초대를 잃지 않는다
  await joinByCode('bob', first.code);
  expect(await connectedTo('bob')).toBe(first.coupleId);
  expect(await myInvite('bob')).toBeNull();
  expect((await getDoc(doc(currentDb, 'invitations', second.code))).exists()).toBe(false);
  currentDb = env.authenticatedContext('alice').firestore();
  expect(await myInvite('alice')).toBeNull(); // 쓴 코드는 다시 보여 주지 않는다
  currentDb = env.authenticatedContext('carol').firestore();
  await expect(joinByCode('carol', second.code)).rejects.toMatchObject({ reason: 'not_found' });
});
