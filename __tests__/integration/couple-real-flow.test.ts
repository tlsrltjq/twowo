import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; } }));
const { cancelPendingInvite, createInvite, ensureCouple, getConnectedCoupleId, getUserCoupleId, joinByCode } = require('../../core/couple');
const { disconnectCouple } = require('../../core/couple/disconnect');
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
  expect(await getUserCoupleId('bob')).toBe(invite.coupleId);
  await expect(joinByCode('bob', 'XXXXXX')).rejects.toMatchObject({ reason: 'not_found' });
  currentDb = alice;
  await expect(createInvite('alice')).rejects.toThrow();
  await disconnectCouple('alice', invite.coupleId);
  expect(await getUserCoupleId('alice')).toBeNull();
  currentDb = bob;
  expect(await getUserCoupleId('bob')).toBeNull();
  currentDb = alice;
  const again = await createInvite('alice');
  expect(again.coupleId).not.toBe(invite.coupleId);
  currentDb = bob;
  expect((await joinByCode('bob', again.code)).coupleId).toBe(again.coupleId);
  expect(await getUserCoupleId('bob')).toBe(again.coupleId);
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
  expect(await getUserCoupleId('carol')).toBeNull();
});

test('concurrent initialization for the same account creates one shared couple', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users', 'alice'), { id: 'alice', coupleId: null });
  });
  currentDb = env.authenticatedContext('alice').firestore();
  const [first, second] = await Promise.all([ensureCouple('alice'), ensureCouple('alice')]);
  expect(first.coupleId).toBe(second.coupleId);
  expect(await getUserCoupleId('alice')).toBe(first.coupleId);
});

test('[BR-10/11] 둘 다 초대를 만든 뒤 한쪽이 취소하면 상대방 코드로 연결된다', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    for (const uid of ['alice', 'bob']) await setDoc(doc(ctx.firestore(), 'users', uid), { id: uid, coupleId: null });
  });
  currentDb = env.authenticatedContext('alice').firestore();
  const first = await createInvite('alice');
  expect(await getConnectedCoupleId('alice')).toBeNull();
  currentDb = env.authenticatedContext('bob').firestore();
  const second = await createInvite('bob');
  await expect(joinByCode('bob', first.code)).rejects.toMatchObject({ reason: 'already_joined' });
  await cancelPendingInvite('bob');
  expect((await getDoc(doc(currentDb, 'invitations', second.code))).exists()).toBe(false);
  await joinByCode('bob', first.code);
  expect(await getConnectedCoupleId('bob')).toBe(first.coupleId);
  await expect(cancelPendingInvite('bob')).rejects.toThrow();
});
