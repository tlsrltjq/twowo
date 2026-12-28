import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: { host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8') } });
});
afterEach(async () => env.clearFirestore());
afterAll(async () => env.cleanup());

test('private couple records are readable only by active members, including list queries', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'couples', 'pair-a'), { id: 'pair-a', memberIds: ['alice', 'bob'], status: 'active', createdAt: new Date() });
    await setDoc(doc(db, 'couples', 'pair-b'), { id: 'pair-b', memberIds: ['carol', 'dave'], status: 'active', createdAt: new Date() });
    await setDoc(doc(db, 'users', 'alice'), { id: 'alice', coupleId: 'pair-a' });
    await setDoc(doc(db, 'users', 'bob'), { id: 'bob', coupleId: 'pair-a' });
    await setDoc(doc(db, 'calendarEvents', 'event-a'), { coupleId: 'pair-a', title: 'private' });
    await setDoc(doc(db, 'calendarEvents', 'event-b'), { coupleId: 'pair-b', title: 'private' });
  });
  const alice = env.authenticatedContext('alice').firestore();
  const carol = env.authenticatedContext('carol').firestore();
  await assertSucceeds(getDocs(query(collection(alice, 'calendarEvents'), where('coupleId', '==', 'pair-a'))));
  await assertFails(getDocs(collection(carol, 'calendarEvents')));
  await assertFails(getDocs(query(collection(carol, 'calendarEvents'), where('coupleId', '==', 'pair-a'))));
  await assertFails(getDoc(doc(carol, 'calendarEvents', 'event-a')));
  await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), 'users', 'bob'), { coupleId: null }); });
  await assertFails(getDoc(doc(env.authenticatedContext('bob').firestore(), 'calendarEvents', 'event-a')));
  await assertSucceeds(updateDoc(doc(alice, 'couples', 'pair-a'), { status: 'disconnected', disconnectedAt: serverTimestamp(), disconnectedBy: 'alice' }));
  await assertFails(getDoc(doc(alice, 'calendarEvents', 'event-a')));
  await assertFails(getDoc(doc(alice, 'users', 'bob')));
  await assertFails(updateDoc(doc(alice, 'couples', 'pair-a'), { status: 'active', disconnectedAt: null, disconnectedBy: null }));
});

test.each(['calendarEvents', 'photos', 'featureSettings', 'dateCandidates', 'moodChecks', 'bingoBoards', 'voteSessions', 'wishlistItems', 'firstMoments', 'foodLogs', 'compliments', 'nightMessages', 'gratitudeEntries', 'playlistSongs'])('%s rejects other accounts and unfiltered lists', async (name) => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'couples', 'pair-a'), { id: 'pair-a', memberIds: ['alice', 'bob'], status: 'active', createdAt: new Date() });
    await setDoc(doc(db, 'users', 'alice'), { id: 'alice', coupleId: 'pair-a' });
    await setDoc(doc(db, name, 'record-a'), { coupleId: 'pair-a' });
  });
  const alice = env.authenticatedContext('alice').firestore();
  const stranger = env.authenticatedContext('stranger').firestore();
  await assertSucceeds(getDocs(query(collection(alice, name), where('coupleId', '==', 'pair-a'))));
  await assertFails(getDocs(collection(stranger, name)));
  await assertFails(getDocs(query(collection(stranger, name), where('coupleId', '==', 'pair-a'))));
});

// 앱에 남은 이전 계정 세션과 새 상대 계정 모두에 동일한 격리 정책을 적용한다.
test.each(['calendarEvents', 'photos', 'featureSettings', 'dateCandidates', 'moodChecks', 'bingoBoards', 'voteSessions', 'wishlistItems', 'firstMoments', 'foodLogs', 'compliments', 'nightMessages', 'gratitudeEntries', 'playlistSongs'])('%s: 해제·새 연결 후 이전 기록 조회·수정·삭제 차단', async name => {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'couples/old'), { status: 'disconnected', memberIds: ['a', 'b'] });
    await setDoc(doc(db, 'couples/new'), { status: 'active', memberIds: ['a', 'c'] });
    for (const uid of ['a', 'c']) await setDoc(doc(db, 'users', uid), { coupleId: 'new' });
    await setDoc(doc(db, 'users/b'), { coupleId: 'old' });
    await setDoc(doc(db, name, 'old-record'), { coupleId: 'old', userId: 'a', addedBy: 'a', createdBy: 'a' });
  });
  for (const uid of ['a', 'b', 'c']) {
    const db = env.authenticatedContext(uid).firestore();
    const ref = doc(db, name, 'old-record');
    await assertFails(getDoc(ref));
    await assertFails(getDocs(query(collection(db, name), where('coupleId', '==', 'old'))));
    await assertFails(updateDoc(ref, { coupleId: 'new' }));
    await assertFails(deleteDoc(ref));
  }
});

test.each(['moodChecks', 'gratitudeEntries', 'wishlistItems'])('%s: 현재 기록을 다른 커플로 옮기는 필드 변경도 차단', async name => {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'couples/pair'), { status: 'active', memberIds: ['a', 'b'] });
    await setDoc(doc(db, 'users/a'), { coupleId: 'pair' });
    await setDoc(doc(db, name, 'record'), { coupleId: 'pair', userId: 'a', addedBy: 'a', name: 'gift', message: 'thanks' });
  });
  const db = env.authenticatedContext('a').firestore();
  await assertSucceeds(getDoc(doc(db, name, 'record')));
  await assertFails(updateDoc(doc(db, name, 'record'), { coupleId: 'other' }));
});

test('식사 사진을 바꾸면서 작성자를 상대방으로 위조할 수 없다', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'couples/pair'), { status: 'active', memberIds: ['a', 'b'] });
    await setDoc(doc(db, 'users/a'), { coupleId: 'pair' });
    await setDoc(doc(db, 'foodLogs/record'), { coupleId: 'pair', userId: 'a' });
  });
  await assertFails(updateDoc(doc(env.authenticatedContext('a').firestore(), 'foodLogs/record'), { userId: 'b' }));
});
