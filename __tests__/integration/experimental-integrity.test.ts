import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, Firestore, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; } }));
import { castVote, startNewRound } from '../../features/date-decision';

const DINNER = { id: 'dinner', title: '저녁' };
let env: RulesTestEnvironment;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: { host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8') } });
});
afterAll(async () => { await env.clearFirestore(); await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'couples/pair'), { memberIds: ['a', 'b'], status: 'active' });
    for (const uid of ['a', 'b']) await setDoc(doc(db, 'users', uid), { coupleId: 'pair' });
    await setDoc(doc(db, 'voteSessions/v'), { coupleId: 'pair', choices: { b: 'dinner' }, status: 'in_progress', startedAt: new Date() });
    await setDoc(doc(db, 'bingoBoards/b'), { coupleId: 'pair', boardType: 'personal', ownerUid: 'a', title: 'mine' });
  });
  currentDb = env.authenticatedContext('a').firestore() as unknown as Firestore;
});

it('상대방 투표를 변경할 수 없다', async () => {
  await assertFails(updateDoc(doc(currentDb, 'voteSessions/v'), { choices: { b: 'forged' } }));
});
it('한 명만 투표한 결과를 강제로 공개할 수 없다', async () => {
  await assertFails(updateDoc(doc(currentDb, 'voteSessions/v'), { status: 'revealed' }));
});
it('시작할 때 상대방 투표를 미리 채울 수 없다', async () => {
  await assertFails(setDoc(doc(currentDb, 'voteSessions/fake'), { coupleId: 'pair', choices: { b: 'forged' }, status: 'in_progress', startedAt: new Date() }));
});
it('개인 빙고 소유자를 바꾸거나 공유 보드로 전환할 수 없다', async () => {
  await assertFails(updateDoc(doc(currentDb, 'bingoBoards/b'), { ownerUid: 'b' }));
  await assertFails(updateDoc(doc(currentDb, 'bingoBoards/b'), { boardType: 'couple' }));
});
it('상대방 이름으로 개인 빙고를 생성하거나 상대방 보드를 삭제할 수 없다', async () => {
  await assertFails(setDoc(doc(currentDb, 'bingoBoards/fake'), { coupleId: 'pair', boardType: 'personal', ownerUid: 'b' }));
  currentDb = env.authenticatedContext('b').firestore() as unknown as Firestore;
  await assertFails(deleteDoc(doc(currentDb, 'bingoBoards/b')));
});
it('실제 서비스로 두 사람이 각자 투표하면 결과 공개, 이후 변경은 차단한다', async () => {
  await env.withSecurityRulesDisabled(ctx => deleteDoc(doc(ctx.firestore(), 'voteSessions/v'))); // 고르는 중인 라운드가 있으면 새로 만들지 않는다
  const id = await startNewRound('pair', 'a');
  await castVote(id, 'a', DINNER, ['a', 'b']);
  expect((await getDoc(doc(currentDb, 'voteSessions', id))).data()?.status).toBe('in_progress');
  currentDb = env.authenticatedContext('b').firestore() as unknown as Firestore;
  await castVote(id, 'b', DINNER, ['a', 'b']);
  expect((await getDoc(doc(currentDb, 'voteSessions', id))).data()).toMatchObject({ status: 'revealed', choices: { a: 'dinner', b: 'dinner' } });
  await assertFails(castVote(id, 'b', { id: 'changed', title: '영화관' }, ['a', 'b']));
});
it('본인 개인 보드 수정과 공유 보드 양쪽 수정은 허용한다', async () => {
  await assertSucceeds(updateDoc(doc(currentDb, 'bingoBoards/b'), { title: 'changed' }));
  await assertSucceeds(setDoc(doc(currentDb, 'bingoBoards/shared'), { coupleId: 'pair', boardType: 'couple', ownerUid: null, items: [] }));
  currentDb = env.authenticatedContext('b').firestore() as unknown as Firestore;
  await assertSucceeds(updateDoc(doc(currentDb, 'bingoBoards/shared'), { title: 'shared' }));
});
