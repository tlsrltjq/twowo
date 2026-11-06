import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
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
  await assertSucceeds(updateDoc(doc(alice, 'couples', 'pair-a'), { status: 'disconnected', disconnectedAt: new Date(), disconnectedBy: 'alice' }));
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
