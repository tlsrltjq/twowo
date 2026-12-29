import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, Firestore, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; } }));
// 기록 열두 가지를 한꺼번에 물으면 에뮬레이터가 어긋난 답을 보내곤 한다(fixtures/retry.ts). 무엇이 지워지는지만 보므로 하나씩 묻는다.
jest.mock('firebase/firestore', () => {
  const real = jest.requireActual('firebase/firestore');
  let before: Promise<unknown> = Promise.resolve();
  return { ...real, getDocsFromServer: (asked: unknown) => { const ask = () => real.getDocsFromServer(asked); before = before.then(ask, ask); return before; } };
});
import { prepareAccountDeletion } from '../../core/auth/accountDeletion';
import { eraseMine } from '../../core/auth/eraseMine';
import { clearAll } from './fixtures/live';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
let env: RulesTestEnvironment;
const asUser = (uid: string) => env.authenticatedContext(uid, { auth_time: Math.floor(Date.now() / 1000) }).firestore();
const raw = <T,>(work: (db: Firestore) => Promise<T>) => {
  let result!: T;
  return env.withSecurityRulesDisabled(async ctx => { result = await work(ctx.firestore() as unknown as Firestore); }).then(() => result);
};
const at = (path: string) => raw(async db => (await getDoc(doc(db, path))).data());
/** 남은 문서의 경로 */
const left = (paths: string[]) => raw(async db => {
  const found = await Promise.all(paths.map(async path => ((await getDoc(doc(db, path))).exists() ? path : null)));
  return found.filter(Boolean);
});

const AUTHORS: Record<string, string> = {
  calendarEvents: 'createdBy', dateCandidates: 'createdBy', photos: 'uploadedBy', moodChecks: 'userId', nightMessages: 'userId',
  gratitudeEntries: 'userId', foodLogs: 'userId', compliments: 'fromUid', firstMoments: 'addedBy', wishlistItems: 'addedBy', playlistSongs: 'addedBy', bingoBoards: 'ownerUid',
};
const THUMB = 'data:image/jpeg;base64,QQ==';
const photo = (coupleId: string, id: string) => `fsphoto:${coupleId}/${id}`;

/** 한 커플 안에 두 사람이 하나씩 남긴 것들. mine 은 지워져야 하고 theirs 는 남아야 한다. */
async function fill(db: Firestore, coupleId: string, me: string, them: string) {
  const mine: string[] = []; const theirs: string[] = [];
  const put = async (path: string, data: Record<string, unknown>, by: string) => {
    await setDoc(doc(db, path), data);
    (by === me ? mine : theirs).push(path);
  };
  for (const uid of [me, them]) {
    const at = `couples/${coupleId}`;
    for (const [name, author] of Object.entries(AUTHORS)) await put(`${name}/${coupleId}-${uid}`, { coupleId, [author]: uid, text: uid }, uid);
    // 일정 사진: 문서 ID 와 원본 ID 가 다르다
    await put(`photos/${coupleId}-shot-${uid}`, { coupleId, eventId: 'e', uploadedBy: uid, originalUrl: photo(coupleId, `shot-${uid}`), thumbUrl: THUMB }, uid);
    await put(`${at}/photoData/shot-${uid}`, { createdBy: uid, data: 'QQ==' }, uid);
    await put(`${at}/album/${coupleId}-shot-${uid}`, { by: uid, source: 'event', sourceId: 'e', ref: photo(coupleId, `shot-${uid}`), thumb: THUMB }, uid);
    // 올린 사람이 적히지 않은 옛 일정 사진
    await put(`photos/${coupleId}-old-${uid}`, { coupleId, eventId: 'e', originalUrl: photo(coupleId, `old-${uid}`), thumbUrl: THUMB }, uid);
    await put(`${at}/photoData/old-${uid}`, { createdBy: uid, data: 'QQ==' }, uid);
    await put(`${at}/album/${coupleId}-old-${uid}`, { by: null, source: 'event', sourceId: 'e', ref: photo(coupleId, `old-${uid}`), thumb: THUMB }, uid);
    // 채팅 글과 사진, 읽은 때, 찜, 어디에도 붙지 않은 원본
    await put(`${at}/messages/text-${uid}`, { senderId: uid, text: 'hi' }, uid);
    await put(`${at}/messages/image-${uid}`, { senderId: uid, text: '', imageUrl: photo(coupleId, `chat-${uid}`) }, uid);
    await put(`${at}/photoData/chat-${uid}`, { createdBy: uid, data: 'QQ==' }, uid);
    await put(`${at}/readStates/${uid}`, { chatReadAt: new Date() }, uid);
    await put(`${at}/wishHolds/${uid}`, { ids: ['w'] }, uid);
    await put(`${at}/photoData/orphan-${uid}`, { createdBy: uid, data: 'QQ==' }, uid);
  }
  return { mine, theirs };
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: { host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8') } });
});
beforeEach(async () => {
  await clearAll(env);
  await raw(async db => {
    await setDoc(doc(db, 'users/alice'), { id: 'alice', coupleId: 'now', displayName: 'Alice' });
    await setDoc(doc(db, 'users/bob'), { id: 'bob', coupleId: 'now', displayName: 'Bob' });
    await setDoc(doc(db, 'couples/now'), { memberIds: ['bob', 'alice'], status: 'active', createdAt: new Date(), coverPhoto: { ref: photo('now', 'cover'), thumb: THUMB, by: 'alice' } });
    await setDoc(doc(db, 'couples/now/photoData/cover'), { createdBy: 'alice', data: 'QQ==' });
  });
  currentDb = asUser('alice');
});
afterAll(async () => { await clearAll(env); await env.cleanup(); });

describe('[BR-A2] 계정을 지울 때', () => {
  it('지금 연결과 지난 연결에서 내가 적고 올린 것만 지우고 상대의 것은 남긴다', async () => {
    const made = await raw(async db => {
      await setDoc(doc(db, 'couples/past'), { memberIds: ['alice', 'carol'], status: 'disconnected', createdAt: new Date(), coverPhoto: { ref: photo('past', 'c'), thumb: THUMB, by: 'carol' } });
      return [await fill(db, 'now', 'alice', 'bob'), await fill(db, 'past', 'alice', 'carol')];
    });
    const [mine, theirs] = [made.flatMap(m => m.mine), made.flatMap(m => m.theirs)];
    await prepareAccountDeletion('alice');
    await assertSucceeds(eraseMine('alice'));
    expect(await left(mine)).toEqual([]);
    expect(await left(theirs)).toEqual(theirs);
    expect(await at('couples/now')).toMatchObject({ status: 'disconnected', coverPhoto: null });
    expect(await left(['couples/now/photoData/cover'])).toEqual([]);
    expect((await at('couples/past'))!.coverPhoto).toMatchObject({ by: 'carol' });
    await assertSucceeds(eraseMine('alice')); // 다 지운 뒤에 다시 불러도 괜찮다
  }, 60_000);

  it('상대가 적은 기록에 내가 붙인 사진은 자리만 비우고, 상대가 붙인 사진은 둔다', async () => {
    await raw(async db => {
      for (const [id, by] of [['mine', 'alice'], ['theirs', 'bob']] as const) {
        await setDoc(doc(db, `firstMoments/${id}`), { coupleId: 'now', addedBy: 'bob', title: '첫 바다', date: '2026-05-05', photoUrl: photo('now', id), thumb: THUMB });
        await setDoc(doc(db, `couples/now/photoData/${id}`), { createdBy: by, data: 'QQ==' });
        await setDoc(doc(db, `couples/now/album/${id}`), { by, source: 'first', sourceId: id, ref: photo('now', id), thumb: THUMB });
      }
      // 함께 하는 빙고판의 내 사진은 원본과 목록만 지운다
      await setDoc(doc(db, 'bingoBoards/shared'), { coupleId: 'now', boardType: 'couple', ownerUid: null, items: ['a'], photos: { 0: { ref: photo('now', 'cell'), by: 'alice' } } });
      await setDoc(doc(db, 'couples/now/photoData/cell'), { createdBy: 'alice', data: 'QQ==' });
      await setDoc(doc(db, 'couples/now/album/cell'), { by: 'alice', source: 'bingo', sourceId: 'shared', ref: photo('now', 'cell'), thumb: THUMB });
    });
    await prepareAccountDeletion('alice');
    await eraseMine('alice');
    expect(await at('firstMoments/mine')).toMatchObject({ title: '첫 바다', photoUrl: null, thumb: null });
    expect(await at('firstMoments/theirs')).toMatchObject({ photoUrl: photo('now', 'theirs'), thumb: THUMB });
    expect(await left(['couples/now/photoData/mine', 'couples/now/album/mine', 'couples/now/photoData/cell', 'couples/now/album/cell'])).toEqual([]);
    expect(await left(['couples/now/photoData/theirs', 'couples/now/album/theirs', 'bingoBoards/shared'])).toHaveLength(3);
  });

  it('한 번에 읽는 수보다 많아도 끝까지 지운다', async () => {
    await raw(async db => {
      const batch = writeBatch(db);
      for (let i = 0; i < 230; i++) batch.set(doc(db, `couples/now/messages/m${i}`), { senderId: 'alice', text: `${i}` });
      for (let i = 0; i < 45; i++) batch.set(doc(db, `foodLogs/f${i}`), { coupleId: 'now', userId: 'alice' });
      for (let i = 0; i < 7; i++) batch.set(doc(db, `couples/now/photoData/p${i}`), { createdBy: 'alice', data: 'QQ==' });
      await batch.commit();
    });
    await prepareAccountDeletion('alice');
    await eraseMine('alice');
    const rest = await raw(async db => Promise.all(['couples/now/messages', 'foodLogs', 'couples/now/photoData'].map(async path => (await getDocs(collection(db, path))).size)));
    expect(rest).toEqual([0, 0, 0]);
  });
});

describe('지우는 동안에 열리는 문', () => {
  beforeEach(async () => { await raw(db => fill(db, 'now', 'alice', 'bob').then(() => {})); });

  it('평소에는 열리지 않는다: 보낸 말과 적은 고마움을 지울 수 없고 커플을 훑을 수 없다', async () => {
    await assertFails(deleteDoc(doc(currentDb, 'couples/now/messages/text-alice')));
    await assertFails(deleteDoc(doc(currentDb, 'gratitudeEntries/now-alice')));
    await assertFails(deleteDoc(doc(currentDb, 'couples/now/readStates/alice')));
    await assertFails(getDocs(query(collection(currentDb, 'couples'), where('memberIds', 'array-contains', 'alice'))));
    await assertFails(getDocs(query(collection(currentDb, 'couples/now/photoData'), where('createdBy', '==', 'alice'))));
    await assertFails(eraseMine('alice'));
  });

  it('상대의 것은 찾을 수도 지울 수도 없고, 내 것도 읽거나 고칠 수는 없다', async () => {
    await prepareAccountDeletion('alice');
    for (const [name, author] of Object.entries(AUTHORS)) {
      await assertFails(getDocs(query(collection(currentDb, name), where(author, '==', 'bob'))));
      await assertFails(getDocs(query(collection(currentDb, name), where('coupleId', '==', 'now'))));
      await assertFails(deleteDoc(doc(currentDb, `${name}/now-bob`)));
      await assertFails(updateDoc(doc(currentDb, `${name}/now-alice`), { text: 'changed' }));
    }
    for (const [name, author, id] of [['messages', 'senderId', 'text-bob'], ['photoData', 'createdBy', 'shot-bob'], ['album', 'by', 'now-shot-bob']] as const) {
      await assertFails(getDocs(query(collection(currentDb, `couples/now/${name}`), where(author, '==', 'bob'))));
      await assertFails(getDocs(collection(currentDb, `couples/now/${name}`)));
      await assertFails(deleteDoc(doc(currentDb, `couples/now/${name}/${id}`)));
    }
    await assertFails(getDocs(query(collection(currentDb, 'photos'), where('originalUrl', '==', photo('now', 'old-bob')))));
    await assertFails(deleteDoc(doc(currentDb, 'photos/now-old-bob')));
    await assertFails(deleteDoc(doc(currentDb, 'couples/now/album/now-old-bob')));
    await assertFails(deleteDoc(doc(currentDb, 'couples/now/readStates/bob')));
    await assertFails(deleteDoc(doc(currentDb, 'couples/now/wishHolds/bob')));
    await assertFails(getDocs(query(collection(currentDb, 'couples'), where('memberIds', 'array-contains', 'bob'))));
    await assertFails(updateDoc(doc(currentDb, 'couples/now'), { status: 'active' }));
    await assertFails(setDoc(doc(currentDb, 'couples/now/messages/new'), { senderId: 'alice', text: 'hi' }));
  });

  it('막아 둔 계정은 지우는 중이어도 열리지 않는다', async () => {
    await prepareAccountDeletion('alice');
    await raw(db => updateDoc(doc(db, 'users/alice'), { accessDisabled: true }));
    await assertFails(getDocs(query(collection(currentDb, 'moodChecks'), where('userId', '==', 'alice'))));
    await assertFails(deleteDoc(doc(currentDb, 'moodChecks/now-alice')));
  });

  it('상대가 건 커버는 뺄 수 없다', async () => {
    await raw(db => updateDoc(doc(db, 'couples/now'), { coverPhoto: { ref: photo('now', 'cover'), thumb: THUMB, by: 'bob' } }));
    await prepareAccountDeletion('alice');
    await assertFails(updateDoc(doc(currentDb, 'couples/now'), { coverPhoto: null }));
  });
});
