import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, Firestore, getDoc, setDoc, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; }, storage: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' } }));
import { deleteEvent } from '../../core/calendar/deleteEvent';
import { buildCoupleExport } from '../../core/export/coupleExport';
import { deletePhoto } from '../../core/storage/delete';

let env: RulesTestEnvironment;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});
afterAll(async () => { await env.clearFirestore(); await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await Promise.all([
      setDoc(doc(db, 'users/a'), { coupleId: 'pair', activeInviteCode: 'PRIVATE' }),
      setDoc(doc(db, 'users/b'), { coupleId: 'pair' }),
      setDoc(doc(db, 'userTokens/a'), { expoPushToken: 'PRIVATE_TOKEN' }),
      setDoc(doc(db, 'couples/pair'), { status: 'active', memberIds: ['a', 'b'] }),
      setDoc(doc(db, 'users/outsider'), { coupleId: 'other' }),
      setDoc(doc(db, 'couples/other'), { status: 'active', memberIds: ['outsider'] }),
      setDoc(doc(db, 'calendarEvents/e'), { coupleId: 'pair', title: 'shared event', photoIds: ['p'] }),
      setDoc(doc(db, 'photos/p'), { coupleId: 'pair', eventId: 'e', originalUrl: 'fsphoto:pair/d' }),
      setDoc(doc(db, 'couples/pair/photoData/d'), { data: 'QUJD', width: 1, height: 1 }),
    ]);
  });
  currentDb = env.authenticatedContext('a').firestore() as unknown as Firestore;
});

describe('buildCoupleExport', () => {
  it('[BR-1/2] 페이지를 넘는 공유 기록·사진을 내보내고 인증 정보와 다른 커플은 제외한다', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore(); const batch = writeBatch(db);
      for (let i = 0; i < 205; i++) batch.set(doc(db, `calendarEvents/item-${i}`), { coupleId: 'pair', title: `event ${i}` });
      batch.set(doc(db, 'calendarEvents/foreign'), { coupleId: 'other', title: 'PRIVATE_EVENT' });
      batch.set(doc(db, 'couples/pair/messages/m'), { text: 'hello', imageUrl: 'fsphoto:pair/d' });
      await batch.commit();
    });
    const result = await buildCoupleExport('pair', 'a');
    expect(result.records.calendarEvents).toHaveLength(206);
    expect(result.records.messages).toEqual([{ id: 'm', text: 'hello', imageUrl: 'fsphoto:pair/d' }]);
    expect(Object.keys(result.photoData)).toEqual(['fsphoto:pair/d']);
    expect(result.photoData['fsphoto:pair/d']?.data).toBe('QUJD');
    expect(JSON.stringify(result)).not.toContain('PRIVATE');
    expect(result.records.users).toBeUndefined();
    expect(result.records.userTokens).toBeUndefined();
  });

  it('[BR-2] 빙고 칸과 쌓는 기록에 붙은 사진도 담는다. 나만 보는 찜은 담지 않는다', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await Promise.all([
        ...['cell', 'moment', 'wish'].map(id => setDoc(doc(db, `couples/pair/photoData/${id}`), { data: 'QUJD', width: 1, height: 1 })),
        setDoc(doc(db, 'bingoBoards/b'), { coupleId: 'pair', items: [], photos: { 3: { ref: 'fsphoto:pair/cell', by: 'a' } } }),
        setDoc(doc(db, 'firstMoments/m'), { coupleId: 'pair', photoUrl: 'fsphoto:pair/moment' }),
        setDoc(doc(db, 'wishlistItems/w'), { coupleId: 'pair', photoUrl: 'fsphoto:pair/wish' }),
        setDoc(doc(db, 'couples/pair/wishHolds/a'), { ids: ['HIDDEN_WISH'] }),
      ]);
    });
    const result = await buildCoupleExport('pair', 'a');
    expect(Object.keys(result.photoData).sort()).toEqual(['cell', 'd', 'moment', 'wish'].map(id => `fsphoto:pair/${id}`));
    expect(JSON.stringify(result)).not.toContain('HIDDEN_WISH');
  });

  it('[BR-2] 누락·잘못된 참조·외부 사진을 별도 목록으로 알린다', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await Promise.all([
        setDoc(doc(db, 'foodLogs/missing'), { coupleId: 'pair', photoUrl: 'fsphoto:pair/missing' }),
        setDoc(doc(db, 'photos/bad'), { coupleId: 'pair', originalUrl: 'fsphoto:other/d' }),
        setDoc(doc(db, 'photos/old'), { coupleId: 'pair', originalUrl: 'https://example.test/old.jpg' }),
      ]);
    });
    const result = await buildCoupleExport('pair', 'a');
    expect(result.missingPhotos.sort()).toEqual(['fsphoto:other/d', 'fsphoto:pair/missing']);
    expect(result.externalPhotos).toEqual(['https://example.test/old.jpg']);
  });

  it.each(['outsider', 'disabled', 'disconnected'])('[BR-1] %s 상태는 내보내기를 거부한다', async state => {
    if (state === 'outsider') currentDb = env.authenticatedContext('outsider').firestore() as unknown as Firestore;
    else await env.withSecurityRulesDisabled(ctx => setDoc(
      doc(ctx.firestore(), state === 'disabled' ? 'users/a' : 'couples/pair'),
      state === 'disabled' ? { accessDisabled: true } : { status: 'disconnected' }, { merge: true },
    ));
    await expect(buildCoupleExport('pair', state === 'outsider' ? 'outsider' : 'a')).rejects.toThrow();
  });

  it('[BR-3] 1000개를 넘으면 잘린 파일 대신 오류를 반환한다', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      for (let offset = 0; offset < 1000; offset += 250) {
        const batch = writeBatch(ctx.firestore());
        for (let i = offset; i < offset + 250; i++) batch.set(doc(ctx.firestore(), `calendarEvents/item-${i}`), { coupleId: 'pair' });
        await batch.commit();
      }
    });
    await expect(buildCoupleExport('pair', 'a')).rejects.toThrow('기록이 많아');
  });

  it('[BR-3] 사진 포함 용량 상한을 넘으면 오류를 반환한다', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      for (let i = 0; i < 10; i++) {
        await setDoc(doc(ctx.firestore(), `photos/large-${i}`), { coupleId: 'pair', originalUrl: `fsphoto:pair/large-${i}` });
        await setDoc(doc(ctx.firestore(), `couples/pair/photoData/large-${i}`), { data: 'A'.repeat(900000) });
      }
    });
    await expect(buildCoupleExport('pair', 'a')).rejects.toThrow('기록 용량이 커서');
  });
});

describe('atomic photo deletion', () => {
  it.each(['photo', 'event'])('[BR-8] %s 삭제 시 현재 사진 데이터와 목록을 함께 정리한다', async target => {
    await (target === 'photo' ? deletePhoto('p') : deleteEvent('e'));
    await env.withSecurityRulesDisabled(async ctx => {
      expect((await getDoc(doc(ctx.firestore(), 'photos/p'))).exists()).toBe(false);
      expect((await getDoc(doc(ctx.firestore(), 'couples/pair/photoData/d'))).exists()).toBe(false);
      const event = await getDoc(doc(ctx.firestore(), 'calendarEvents/e'));
      if (target === 'photo') expect(event.data()?.photoIds).toEqual([]);
      else expect(event.exists()).toBe(false);
    });
  });

  it('[BR-8] 일정 변경이 서버에서 거부되면 사진 원본·메타데이터도 보존한다', async () => {
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'calendarEvents/e'), { title: '' }, { merge: true }));
    await expect(deletePhoto('p')).rejects.toThrow();
    expect((await getDoc(doc(currentDb, 'photos/p'))).exists()).toBe(true);
    expect((await getDoc(doc(currentDb, 'couples/pair/photoData/d'))).exists()).toBe(true);
  });
});
