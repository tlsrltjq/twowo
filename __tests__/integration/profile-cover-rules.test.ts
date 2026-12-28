/**
 * 통합 테스트: 프로필 사진·커버 사진·채팅 고정의 저장과 보안 규칙
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, Firestore, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; }, auth: {}, storage: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn(async () => ({ base64: 'QUJD', width: 10, height: 10 })) }));
import { clearCoverPhoto, setCoverPhoto } from '../../core/couple/cover';
import { saveProfile } from '../../core/couple/profile';
import { setSince } from '../../core/couple/since';
import { getTodayKST, toKSTYMD } from '../../core/utils/date';

let env: RulesTestEnvironment;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const couple = async (db: Firestore) => (await getDoc(doc(db, 'couples/pair'))).data()!;
const seed = (path: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path), data));

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});
beforeEach(async () => {
  await env.clearFirestore();
  await seed('couples/pair', { memberIds: ['a', 'b'], status: 'active', createdAt: new Date() });
  await seed('users/a', { id: 'a', displayName: '하늘', coupleId: 'pair' });
  await seed('users/b', { id: 'b', displayName: '바다', coupleId: 'pair' });
  await seed('users/x', { id: 'x', displayName: '남', coupleId: null });
  await seed('couples/pair/messages/m1', { senderId: 'b', text: '안녕' });
  currentDb = as('a');
});
afterAll(() => env.cleanup());

describe('프로필', () => {
  it('[BR-PF2] 내 이름과 사진을 저장하면 상대가 읽을 수 있고, 남은 읽을 수 없다', async () => {
    await saveProfile('a', { name: '구름', photoUri: 'file:///me.jpg' });
    expect((await getDoc(doc(as('b'), 'users/a'))).data()).toMatchObject({ displayName: '구름', photo: 'data:image/jpeg;base64,QUJD', coupleId: 'pair' });
    await assertFails(getDoc(doc(as('x'), 'users/a')));
  });

  it('[BR-PF2] 상대의 프로필은 고칠 수 없고, 큰 사진이나 바깥 주소는 저장할 수 없다', async () => {
    await assertFails(updateDoc(doc(currentDb, 'users/b'), { displayName: '바꿈' }));
    await assertFails(updateDoc(doc(currentDb, 'users/a'), { photo: `data:image/jpeg;base64,${'A'.repeat(130_001)}` }));
    await assertFails(updateDoc(doc(currentDb, 'users/a'), { photo: 'https://example.com/a.jpg' }));
  });
});

it('[BR-AN1] 사귄 날은 둘 중 누구나 고치고, 남과 해제된 연결에서는 고칠 수 없다', async () => {
  await setSince('pair', '2026-01-15');
  currentDb = as('b');
  await setSince('pair', getTodayKST());
  expect(toKSTYMD((await couple(as('a'))).anniversaryDate.toDate())).toBe(getTodayKST());
  currentDb = as('x');
  await assertFails(setSince('pair', '2026-01-15'));
  await seed('couples/pair', { memberIds: ['a', 'b'], status: 'disconnected', createdAt: new Date() });
  currentDb = as('a');
  await assertFails(setSince('pair', '2026-01-15'));
});

describe('커버 사진', () => {
  it('[BR-CV1] 한 사람이 걸면 상대도 보고, 바꾸면 예전 원본이 지워진다', async () => {
    await setCoverPhoto('pair', 'a', 'file:///one.jpg');
    const first = (await couple(as('b'))).coverPhoto;
    expect(first).toMatchObject({ by: 'a', thumb: 'data:image/jpeg;base64,QUJD' });
    const original = (url: string) => getDoc(doc(as('b'), `couples/pair/photoData/${url.split('/')[1]}`));
    expect((await original(first.ref)).exists()).toBe(true);

    currentDb = as('b');
    await setCoverPhoto('pair', 'b', 'file:///two.jpg');
    const second = (await couple(as('a'))).coverPhoto;
    expect(second.by).toBe('b');
    expect((await original(first.ref)).exists()).toBe(false);
    expect((await original(second.ref)).exists()).toBe(true);
  });

  it('[BR-CV2] 커버를 빼면 원본도 지워진다', async () => {
    await setCoverPhoto('pair', 'a', 'file:///one.jpg');
    const { ref } = (await couple(currentDb)).coverPhoto;
    await clearCoverPhoto('pair');
    expect((await couple(currentDb)).coverPhoto).toBeNull();
    expect((await getDoc(doc(currentDb, `couples/pair/photoData/${ref.split('/')[1]}`))).exists()).toBe(false);
  });

  it('[BR-CV1] 남의 이름으로, 다른 커플의 사진으로, 다른 필드와 함께는 걸 수 없다', async () => {
    const cover = (patch: Record<string, unknown>) => ({ ref: 'fsphoto:pair/p1', thumb: 'data:image/jpeg;base64,QQ==', by: 'a', at: serverTimestamp(), ...patch });
    const pair = doc(currentDb, 'couples/pair');
    await assertSucceeds(updateDoc(pair, { coverPhoto: cover({}) }));
    await assertFails(updateDoc(pair, { coverPhoto: cover({ by: 'b' }) }));
    await assertFails(updateDoc(pair, { coverPhoto: cover({ ref: 'fsphoto:other/p1' }) }));
    await assertFails(updateDoc(pair, { coverPhoto: cover({ thumb: 'A'.repeat(120_001) }) }));
    await assertFails(updateDoc(pair, { coverPhoto: cover({}), memberIds: ['a', 'x'] }));
    await assertFails(updateDoc(doc(as('x'), 'couples/pair'), { coverPhoto: cover({ by: 'x' }) }));
  });

  it('[BR-CV1] 해제된 연결의 커버는 바꿀 수 없다', async () => {
    await seed('couples/pair', { memberIds: ['a', 'b'], status: 'disconnected', createdAt: new Date() });
    await assertFails(setCoverPhoto('pair', 'a', 'file:///one.jpg'));
  });
});

describe('채팅 고정', () => {
  it('[chat BR-13] 있는 메시지만 고정하고, 누구나 풀 수 있다', async () => {
    await assertSucceeds(updateDoc(doc(currentDb, 'couples/pair'), { pinnedMessageId: 'm1' }));
    await assertFails(updateDoc(doc(currentDb, 'couples/pair'), { pinnedMessageId: 'none' }));
    await assertSucceeds(updateDoc(doc(as('b'), 'couples/pair'), { pinnedMessageId: null }));
    await assertFails(updateDoc(doc(as('x'), 'couples/pair'), { pinnedMessageId: 'm1' }));
  });
});
