import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteField, doc, Firestore, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; } }));
import { prepareAccountDeletion } from '../../core/auth/accountDeletion';
import { createInvite, disconnectCouple, joinByCode, readConnection, restoreCouple } from '../../core/couple';
import { clearAll } from './fixtures/live';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
let env: RulesTestEnvironment;
const as = (uid: string) => { currentDb = env.authenticatedContext(uid, { auth_time: Math.floor(Date.now() / 1000) }).firestore(); return currentDb; };
const raw = (work: (db: Firestore) => Promise<unknown>) => env.withSecurityRulesDisabled(async ctx => { await work(ctx.firestore() as unknown as Firestore); });
const status = async () => { let found: unknown; await raw(async db => { found = (await getDoc(doc(db, 'couples/pair'))).data()?.status; }); return found; };
/** 규칙이 허락하는 되돌리기와 똑같은 값 */
const active = () => ({ status: 'active', disconnectedAt: deleteField(), disconnectedBy: deleteField() });
const restore = (uid: string, extra: Record<string, unknown> = {}) => updateDoc(doc(as(uid), 'couples/pair'), { ...active(), ...extra });
const read = (uid: string) => getDoc(doc(as(uid), 'couples/pair/messages/m'));

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: { host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8') } });
});
beforeEach(async () => {
  await clearAll(env);
  await raw(async db => {
    for (const uid of ['alice', 'bob']) await setDoc(doc(db, 'users', uid), { id: uid, coupleId: 'pair', displayName: uid });
    for (const uid of ['carol', 'eve']) await setDoc(doc(db, 'users', uid), { id: uid, coupleId: null, displayName: uid });
    await setDoc(doc(db, 'couples/pair'), { memberIds: ['alice', 'bob'], status: 'active', createdAt: new Date(), anniversaryDate: new Date() });
    await setDoc(doc(db, 'couples/pair/messages/m'), { senderId: 'bob', text: 'hi' });
  });
  as('alice');
  await disconnectCouple('alice', 'pair');
});
afterAll(async () => { await clearAll(env); await env.cleanup(); });

describe('[BR-D4] 되돌리기', () => {
  it('두 사람 모두 새로 연결하지 않았으면 끊은 사람이 되돌리고, 기록이 다시 보인다', async () => {
    await assertFails(read('bob'));
    as('alice');
    expect(await readConnection('pair')).toEqual({ coupleId: null, ended: { coupleId: 'pair', by: 'alice' } });
    await assertSucceeds(restoreCouple('alice', 'pair'));
    expect(await readConnection('pair')).toEqual({ coupleId: 'pair', ended: null });
    await assertSucceeds(read('alice'));
    await assertSucceeds(read('bob'));
  });

  it('상대가 원하지 않으면 다시 끊을 수 있고, 이제는 그 사람만 되돌릴 수 있다', async () => {
    await restoreCouple('alice', 'pair');
    as('bob');
    await assertSucceeds(disconnectCouple('bob', 'pair'));
    await assertFails(restore('alice'));
    as('bob');
    await assertSucceeds(restoreCouple('bob', 'pair'));
  });

  it('상대와 남은 되돌릴 수 없다', async () => {
    await assertFails(restore('bob'));
    await assertFails(restore('eve'));
    expect(await status()).toBe('disconnected');
  });

  it.each([
    ['alice', '끊은 사람이 새 초대를 만들었으면'],
    ['bob', '상대가 새 초대를 만들었으면'],
  ])('%s: %s 되돌릴 수 없다', async uid => {
    as(uid);
    await createInvite(uid);
    await assertFails(restore('alice'));
  });

  it.each(['alice', 'bob'])('%s 가 다른 사람과 이어졌으면 되돌릴 수 없고, 앞 연결을 다시 가리킬 수도 없다', async uid => {
    as('carol');
    const invite = await createInvite('carol');
    as(uid);
    await joinByCode(uid, invite.code);
    await assertFails(restore('alice'));
    // 새 연결까지 끊고 옛 연결로 돌아가 보아도 막힌다
    as(uid);
    await disconnectCouple(uid, invite.coupleId);
    await assertFails(updateDoc(doc(currentDb, 'users', uid), { coupleId: 'pair' }));
    await updateDoc(doc(currentDb, 'users', uid), { coupleId: null });
    await assertFails(updateDoc(doc(currentDb, 'users', uid), { coupleId: 'pair' }));
    await assertFails(restore('alice'));
  });

  it('상대가 계정을 지웠거나 막힌 계정이 있으면 되돌릴 수 없다', async () => {
    await raw(db => updateDoc(doc(db, 'users/bob'), { accessDisabled: true }));
    await assertFails(restore('alice'));
    await raw(db => updateDoc(doc(db, 'users/bob'), { accessDisabled: false }));
    as('bob');
    await prepareAccountDeletion('bob');
    await assertFails(restore('alice'));
  });

  it('상태 말고 다른 것을 함께 고치거나, 끊은 흔적을 남긴 채로는 되돌릴 수 없다', async () => {
    await assertFails(restore('alice', { anniversaryDate: new Date(0) }));
    await assertFails(restore('alice', { memberIds: ['alice', 'eve'] }));
    await assertFails(restore('alice', { disconnectedBy: null }));
    await assertFails(restore('alice', { disconnectedBy: 'bob' }));
    await assertFails(updateDoc(doc(as('alice'), 'couples/pair'), { status: 'active' }));
    await assertSucceeds(restore('alice'));
  });

  it('혼자 만들었다가 거둔 초대는 되돌릴 연결이 아니다', async () => {
    await raw(async db => {
      await setDoc(doc(db, 'couples/solo'), { memberIds: ['carol'], status: 'disconnected', createdAt: new Date(), disconnectedAt: new Date(), disconnectedBy: 'carol' });
      await updateDoc(doc(db, 'users/carol'), { coupleId: 'solo' });
    });
    await assertFails(updateDoc(doc(as('carol'), 'couples/solo'), active()));
  });
});
