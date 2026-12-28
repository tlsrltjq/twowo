/**
 * 통합 테스트: 고친 앱이나 다른 도구로 보낸 값(ADR-044). 상대의 앱을 멈추게 하는 값, 남의 자리를 차지하는 문서,
 * 두 연결에 걸치는 것, 모르는 사람이 만드는 큰 문서를 규칙이 막는지 본다.
 */
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, Firestore, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

import { getTodayKST } from '../../core/utils/date';
import { clearAll } from './fixtures/live';

let env: RulesTestEnvironment;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const at = (uid: string, path: string) => doc(as(uid), path);
const seed = (path: string, data: Record<string, unknown>) => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), path), data));
const today = getTodayKST();
const day = (n: number) => new Date(Date.now() + n * 86_400_000);
const THUMB = 'data:image/jpeg;base64,QUJD';

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});
beforeEach(async () => {
  await clearAll(env);
  await seed('couples/pair', { id: 'pair', memberIds: ['a', 'b'], status: 'active', createdAt: day(-100) });
  for (const uid of ['a', 'b']) await seed(`users/${uid}`, { id: uid, displayName: uid, coupleId: 'pair' });
  for (const uid of ['c', 'x']) await seed(`users/${uid}`, { id: uid, displayName: uid, coupleId: null });
});
afterAll(() => env.cleanup());

/** 새 연결을 만들고 그리로 옮긴다. 앱의 ensureCouple 과 같은 두 쓰기 */
const start = (uid: string, id: string, extra: Record<string, unknown> = {}) => {
  const db = as(uid);
  return writeBatch(db)
    .set(doc(db, 'couples', id), { id, memberIds: [uid], createdAt: serverTimestamp(), status: 'active', ...extra })
    .update(doc(db, 'users', uid), { coupleId: id }).commit();
};
const cut = (uid: string, extra: Record<string, unknown> = {}) =>
  updateDoc(at(uid, 'couples/pair'), { status: 'disconnected', disconnectedAt: serverTimestamp(), disconnectedBy: uid, ...extra });

const own = { coupleId: 'pair', userId: 'b', date: today };
const event = { coupleId: 'pair', createdBy: 'b', type: 'date', title: '서점', date: day(1), endDate: null, photoIds: [], createdAt: day(0), updatedAt: day(0) };
const object = { a: 1 };

/** [이름, 문서, 앱이 쓰는 값, 막아야 하는 값들] */
const RECORDS: [string, string, Record<string, unknown>, Record<string, unknown>[]][] = [
  ['채팅', 'couples/pair/messages/m', { senderId: 'b', text: 'hi', createdAt: serverTimestamp() }, [
    { createdAt: 'x' }, { createdAt: new Date('2100-01-01') }, { createdAt: day(-10) }, { imageUrl: object }, { thumb: 'https://example.com/t.png' }, { junk: 'x' },
  ]],
  ['칭찬', 'compliments/c', { coupleId: 'pair', fromUid: 'b', toUid: 'a', text: '멋져', readAt: null, createdAt: serverTimestamp() }, [
    { text: object }, { text: '' }, { createdAt: 'x' }, { createdAt: new Date('2100-01-01') }, { junk: 'x' },
  ]],
  ['상태 한 줄', `moodChecks/pair_b_${today}`, { ...own, mood: 'good', canMeet: true, memo: '좋아', createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, [{ memo: object }, { memo: ['x'] }, { mood: object }]],
  ['고마움', `gratitudeEntries/pair_b_${today}`, { ...own, message: '고마워', createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, [{ message: object }, { message: ['x'] }]],
  ['한 마디', `nightMessages/pair_b_${today}_night`, { ...own, type: 'night', text: '잘 자', sentAt: serverTimestamp() }, [{ text: object }, { text: ['x'] }]],
  ['밥', `foodLogs/pair_b_${today}_lunch`, { ...own, mealType: 'lunch', name: '점심', photoUrl: 'fsphoto:pair/p', thumb: THUMB, loggedAt: serverTimestamp() }, [
    { name: object }, { name: 'x'.repeat(200) }, { photoUrl: object }, { photoUrl: 'fsphoto:other/p' }, { thumb: object }, { heartAt: serverTimestamp() },
  ]],
  ['일정', 'calendarEvents/e', event, [
    { createdAt: 'x' }, { date: 'x' }, { endDate: 'x' }, { updatedAt: 'x' }, { memo: object }, { memo: 'x'.repeat(5000) }, { placeName: object }, { createdBy: 'a' },
  ]],
  ['고르기', 'voteSessions/v', { coupleId: 'pair', status: 'in_progress', choices: {}, startedAt: serverTimestamp() }, [{ startedAt: 'x' }, { startedAt: new Date('2100-01-01') }]],
  ['후보', 'dateCandidates/d', { coupleId: 'pair', title: '전주', createdBy: 'b', createdAt: serverTimestamp() }, [{ createdBy: 'a' }, { createdAt: 'x' }]],
  ['빙고', 'bingoBoards/g', { coupleId: 'pair', boardType: 'couple', ownerUid: null, status: 'active', items: Array(25).fill('산책'), checkedItems: {}, checkedBy: {}, photos: {}, completedLines: [], startedAt: serverTimestamp() }, [
    { items: 1 }, { items: Array(26).fill('산책') }, { items: ['x'.repeat(5000)] }, { startedAt: 1 }, { completedAt: 'x' },
  ]],
  ['쓰는 기능', 'featureSettings/pair_couple-bingo', { coupleId: 'pair', featureId: 'couple-bingo', enabled: false, updatedAt: serverTimestamp() }, [{ enabled: 'x' }, { featureId: 'daily-food' }, { junk: 'x' }]],
  ['일정 사진', 'photos/p', { id: 'p', eventId: 'e', coupleId: 'pair', uploadedBy: 'b', originalUrl: 'fsphoto:pair/o', thumbUrl: THUMB, width: 1, height: 1, createdAt: serverTimestamp() }, [
    { uploadedBy: 'a' }, { originalUrl: object }, { thumbUrl: 'x'.repeat(200_000) },
  ]],
  ['사진 묶음', 'couples/pair/album/p', { date: today, source: 'food', sourceId: 'f', ref: 'fsphoto:pair/p', thumb: THUMB, by: 'b', createdAt: serverTimestamp() }, [{ createdAt: 'x' }, { ref: 'x'.repeat(5000) }]],
];

describe('상대의 앱을 멈추게 하는 값', () => {
  it.each(RECORDS)('%s: 앱이 쓰는 모양만 받는다', async (_, path, good, bad) => {
    const passed: string[] = [];
    for (const change of bad) {
      await assertFails(setDoc(at('b', path), { ...good, ...change })).catch(() => passed.push(JSON.stringify(change).slice(0, 80)));
      await env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path).delete());
    }
    expect(passed).toEqual([]);
    await assertSucceeds(setDoc(at('b', path), good));
  });

  it('사귄 날은 시각만, 내일보다 늦지 않게', async () => {
    for (const anniversaryDate of ['x', object, 'x'.repeat(5000), new Date('9999-12-31')]) await assertFails(updateDoc(at('b', 'couples/pair'), { anniversaryDate }));
    await assertSucceeds(updateDoc(at('b', 'couples/pair'), { anniversaryDate: Timestamp.fromDate(day(-400)) }));
  });

  it('이름은 글자만. 앱이 쓰지 않는 칸은 적지 못한다', async () => {
    for (const change of [{ displayName: 1 }, { displayName: object }, { displayName: 'x'.repeat(5000) }, { junk: 'x' }]) await assertFails(updateDoc(at('b', 'users/b'), change));
    await assertSucceeds(updateDoc(at('b', 'users/b'), { displayName: '바다' }));
  });

  it('커버는 짧은 참조와 문서 안의 작은 사진만', async () => {
    const cover = { ref: 'fsphoto:pair/p', thumb: THUMB, by: 'b', at: serverTimestamp() };
    for (const change of [{ ref: `fsphoto:pair/${'x'.repeat(5000)}` }, { thumb: 'https://example.com/t.png' }]) await assertFails(updateDoc(at('b', 'couples/pair'), { coverPhoto: { ...cover, ...change } }));
    await assertSucceeds(updateDoc(at('b', 'couples/pair'), { coverPhoto: cover }));
  });

  it('고치면서도 깨진 값을 넣지 못한다', async () => {
    await seed('calendarEvents/e', event);
    await seed(`nightMessages/pair_b_${today}_night`, { ...own, type: 'night', text: '잘 자' });
    await seed('bingoBoards/g', { coupleId: 'pair', status: 'active', items: ['산책'], startedAt: day(-1) });
    await assertFails(updateDoc(at('b', 'calendarEvents/e'), { type: object }));
    await assertFails(updateDoc(at('b', 'calendarEvents/e'), { createdAt: 'x' }));
    await assertFails(updateDoc(at('b', `nightMessages/pair_b_${today}_night`), { text: 'x'.repeat(5000) }));
    await assertFails(updateDoc(at('b', 'bingoBoards/g'), { startedAt: 'x' }));
    await assertSucceeds(updateDoc(at('b', 'calendarEvents/e'), { title: '전시', type: 'general', date: day(2), updatedAt: day(0) }));
    await assertSucceeds(updateDoc(at('b', 'bingoBoards/g'), { status: 'completed', completedAt: serverTimestamp() }));
  });
});

describe('남의 하루 자리', () => {
  const PLACES: [string, string, Record<string, unknown>][] = [
    ['상태 한 줄', `moodChecks/pair_a_${today}`, { mood: 'good', canMeet: false, memo: null }],
    ['고마움', `gratitudeEntries/pair_a_${today}`, { message: '고마워' }],
    ['한 마디', `nightMessages/pair_a_${today}_night`, { type: 'night', text: '잘 자' }],
    ['밥', `foodLogs/pair_a_${today}_lunch`, { mealType: 'lunch', name: '점심', photoUrl: null }],
  ];
  it.each(PLACES)('%s: 상대도, 모르는 사람도 내 자리에 쓰지 못한다', async (_, path, data) => {
    await assertFails(setDoc(at('b', path), { ...data, ...own }));
    await start('x', 'mine');
    await assertFails(setDoc(at('x', path), { ...data, coupleId: 'mine', userId: 'x', date: today }));
    await assertSucceeds(setDoc(at('a', path), { ...data, coupleId: 'pair', userId: 'a', date: today }));
  });

  it('밥의 더 찍은 것은 아무 데도 겹치지 않는 자리에 쌓인다', async () => {
    const extra = { ...own, mealType: 'extra', name: '추가', photoUrl: 'fsphoto:pair/p', loggedAt: serverTimestamp() };
    await assertSucceeds(setDoc(at('b', 'foodLogs/Abcdefghij0123456789'), extra));
    await assertFails(setDoc(at('b', 'foodLogs/anywhere'), extra));
  });
});

describe('남의 이름을 빌리기', () => {
  it('일정을 적은 사람, 사진과 후보의 주인은 바뀌지 않는다', async () => {
    await seed('calendarEvents/e', { ...event, createdBy: 'a' });
    await seed('photos/p', { coupleId: 'pair', eventId: 'e', uploadedBy: 'a', originalUrl: 'fsphoto:pair/o', thumbUrl: THUMB });
    await seed('dateCandidates/d', { coupleId: 'pair', title: '전주', createdBy: 'a' });
    await assertFails(updateDoc(at('b', 'calendarEvents/e'), { createdBy: 'b' }));
    await assertFails(updateDoc(at('b', 'photos/p'), { thumbUrl: 'data:image/jpeg;base64,WA==' }));
    await assertFails(updateDoc(at('b', 'dateCandidates/d'), { title: '바꿈' }));
    await assertFails(updateDoc(at('a', 'photos/p'), { uploadedBy: 'b' }));
  });
});

describe('두 연결에 걸치기', () => {
  it('[BR-7] 이어진 채로 새 연결을 만들어 옮겨 갈 수 없다. 끊은 뒤에는 된다', async () => {
    await assertFails(start('a', 'other'));
    await assertSucceeds(cut('a'));
    await assertSucceeds(start('a', 'other'));
  });

  it('혼자 기다리던 연결은 두고 옮길 수 있다', async () => {
    await assertSucceeds(start('c', 'first'));
    await assertSucceeds(start('c', 'second'));
  });

  it('[BR-D3] 새로 연결한 사람은 끊긴 연결의 커버와 사귄 날을 읽지 못한다. 아직 아무 데도 가지 않은 사람은 되돌리려고 읽는다', async () => {
    await assertSucceeds(getDoc(at('b', 'couples/pair')));
    await cut('a');
    await assertSucceeds(getDoc(at('b', 'couples/pair')));
    await assertSucceeds(start('b', 'other'));
    await assertFails(getDoc(at('b', 'couples/pair')));
    await assertSucceeds(getDoc(at('a', 'couples/pair')));
  });

  it('끊은 때는 서버의 시각이다', async () => {
    for (const disconnectedAt of ['x', new Date('2000-01-01'), day(1)]) await assertFails(cut('a', { disconnectedAt }));
    await assertSucceeds(cut('a'));
  });
});

describe('모르는 사람이 만드는 문서', () => {
  it('연결 문서에는 정해진 칸만, 만든 때는 서버의 시각으로', async () => {
    for (const extra of [{ junk: 'x'.repeat(1000) }, { createdAt: 'x' }, { createdAt: new Date('2000-01-01') }, { id: 'else' }, { coverPhoto: object }]) await assertFails(start('x', 'big', extra));
    await assertSucceeds(start('x', 'fine'));
  });

  it('초대는 내 연결의 것만, 이틀 안에 끝나게', async () => {
    const invitation = { coupleId: 'mine', createdBy: 'x', createdAt: serverTimestamp(), expiresAt: day(1) };
    await assertFails(setDoc(at('x', 'invitations/AAAAAA'), { ...invitation, coupleId: null }));
    await start('x', 'mine');
    for (const change of [{ expiresAt: new Date('3000-01-01') }, { expiresAt: 'x' }, { junk: 'x' }]) await assertFails(setDoc(at('x', 'invitations/AAAAAA'), { ...invitation, ...change }));
    await assertSucceeds(setDoc(at('x', 'invitations/AAAAAA'), invitation));
  });

  it('내 문서에도 정해진 칸만', async () => {
    await assertFails(setDoc(at('new', 'users/new'), { id: 'new', displayName: '새 사람', coupleId: null, junk: 'x' }));
    await assertSucceeds(setDoc(at('new', 'users/new'), { id: 'new', displayName: '새 사람', coupleId: null }));
    await assertFails(setDoc(at('x', 'userTokens/x'), { expoPushToken: 'x'.repeat(5000), uid: 'x', updatedAt: day(0) }));
    await assertSucceeds(setDoc(at('x', 'userTokens/x'), { expoPushToken: 'ExponentPushToken[x]', uid: 'x', updatedAt: day(0) }));
  });
});
