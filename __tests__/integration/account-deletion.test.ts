import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; } }));
import { prepareAccountDeletion } from '../../core/auth/accountDeletion';
import { ensureUserDoc } from '../../core/couple';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
let env: RulesTestEnvironment;
const asUser = (uid: string, secondsAgo = 0) => env.authenticatedContext(uid, { auth_time: Math.floor(Date.now() / 1000) - secondsAgo }).firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'alice'), { id: 'alice', coupleId: 'pair', displayName: 'Alice', activeInviteCode: 'ABC234' });
    await setDoc(doc(db, 'users', 'bob'), { id: 'bob', coupleId: 'pair', displayName: 'Bob' });
    await setDoc(doc(db, 'couples', 'pair'), { memberIds: ['alice', 'bob'], status: 'active', createdAt: new Date() });
    await setDoc(doc(db, 'userTokens', 'alice'), { expoPushToken: 'synthetic-token' });
    await setDoc(doc(db, 'invitations', 'ABC234'), { createdBy: 'alice', coupleId: 'pair' });
    await setDoc(doc(db, 'couples/pair/messages', 'message'), { senderId: 'alice', text: 'retained' });
    await setDoc(doc(db, 'couples/pair/photoData', 'photo'), { createdBy: 'bob', data: 'QUJD' });
    await setDoc(doc(db, 'calendarEvents', 'event'), { coupleId: 'pair', createdBy: 'alice', title: 'retained' });
  });
  currentDb = asUser('alice');
});
afterAll(async () => { await env.clearFirestore(); await env.cleanup(); });

it('[BR-A2] 첫 단계는 연결·프로필·토큰·초대만 정리하고 기록과 상대방 계정은 건드리지 않는다', async () => {
  await assertSucceeds(prepareAccountDeletion('alice'));
  expect(await ensureUserDoc('alice', '')).toMatchObject({ deleting: true });
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const profile = (await getDoc(doc(db, 'users', 'alice'))).data()!;
    expect(Object.keys(profile).sort()).toEqual(['coupleId', 'deletionRequestedAt', 'id']);
    expect((await getDoc(doc(db, 'userTokens', 'alice'))).exists()).toBe(false);
    expect((await getDoc(doc(db, 'invitations', 'ABC234'))).exists()).toBe(false);
    expect((await getDoc(doc(db, 'couples', 'pair'))).data()?.status).toBe('disconnected');
    expect((await getDoc(doc(db, 'users', 'bob'))).data()?.displayName).toBe('Bob');
    for (const path of ['couples/pair/messages/message', 'couples/pair/photoData/photo', 'calendarEvents/event']) {
      expect((await getDoc(doc(db, path))).exists()).toBe(true);
    }
  });
});
it('[BR-A1] 최근 재인증 없이 직접 탈퇴 요청하면 부분 변경도 남지 않는다', async () => {
  currentDb = asUser('alice', 600);
  await assertFails(prepareAccountDeletion('alice'));
  await env.withSecurityRulesDisabled(async ctx => {
    expect((await getDoc(doc(ctx.firestore(), 'couples', 'pair'))).data()?.status).toBe('active');
    expect((await getDoc(doc(ctx.firestore(), 'users', 'alice'))).data()?.displayName).toBe('Alice');
  });
});
it('[BR-A3] 같은 요청과 앱 재시작 후 재시도를 안전하게 반복할 수 있다', async () => {
  await assertSucceeds(prepareAccountDeletion('alice'));
  currentDb = asUser('alice');
  await assertSucceeds(prepareAccountDeletion('alice'));
});
it('[BR-A4] 기존 토큰으로 기록 접근·프로필 복원·재연결을 할 수 없다', async () => {
  const before = currentDb;
  await assertSucceeds(prepareAccountDeletion('alice'));
  await assertFails(getDoc(doc(before, 'couples/pair/messages', 'message')));
  await assertFails(getDoc(doc(before, 'calendarEvents', 'event')));
  await assertFails(setDoc(doc(before, 'users', 'alice'), { id: 'alice', coupleId: null, displayName: 'restored' }));
  await assertFails(updateDoc(doc(before, 'users', 'alice'), { coupleId: 'pair' }));
  await assertFails(getDoc(doc(asUser('bob'), 'users', 'alice')));
});
it('[BR-A2] 연결·토큰·초대 정리 없이 탈퇴 표식만 기록할 수 없다', async () => {
  await assertFails(setDoc(doc(currentDb, 'users', 'alice'), { id: 'alice', coupleId: null, deletionRequestedAt: serverTimestamp() }));
});
it('[BR-A2] 다른 사람의 계정을 탈퇴시킬 수 없다', async () => {
  currentDb = asUser('bob');
  await assertFails(prepareAccountDeletion('alice'));
});
it.each(['unpaired', 'disconnected', 'missing-couple'])('[BR-A2] %s 상태에서도 탈퇴할 수 있다', async state => {
  await env.withSecurityRulesDisabled(async ctx => {
    if (state === 'unpaired') await updateDoc(doc(ctx.firestore(), 'users', 'alice'), { coupleId: null });
    if (state === 'disconnected') await updateDoc(doc(ctx.firestore(), 'couples', 'pair'), { status: 'disconnected' });
    if (state === 'missing-couple') await updateDoc(doc(ctx.firestore(), 'users', 'alice'), { coupleId: 'missing' });
  });
  await assertSucceeds(prepareAccountDeletion('alice'));
});
