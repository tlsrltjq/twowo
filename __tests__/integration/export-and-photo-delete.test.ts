import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, disableNetwork, doc, enableNetwork, Firestore, getDoc, getDocFromServer, onSnapshot, query, setDoc, where, writeBatch,
} from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; }, storage: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' } }));
import { deleteEvent } from '../../core/calendar/deleteEvent';
import { writeCoupleExport } from '../../core/export/coupleExport';
import { deletePhoto } from '../../core/storage/delete';
import { steadily } from '../../core/utils/firestore';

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

/** 넘겨받은 조각을 차례로 이은 파일과 그것을 다시 연 것 */
async function exported(uid = 'a', maxReads?: number) {
  let json = '';
  const leftOut = await writeCoupleExport('pair', uid, piece => { json += piece; }, maxReads);
  return { json, leftOut, file: JSON.parse(json) };
}

describe('writeCoupleExport', () => {
  it('[BR-1/2] 페이지를 넘는 공유 기록·사진을 내보내고 인증 정보와 다른 커플은 제외한다', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore(); const batch = writeBatch(db);
      for (let i = 0; i < 205; i++) batch.set(doc(db, `calendarEvents/item-${i}`), { coupleId: 'pair', title: `event ${i}` });
      batch.set(doc(db, 'calendarEvents/foreign'), { coupleId: 'other', title: 'PRIVATE_EVENT' });
      batch.set(doc(db, 'couples/pair/messages/m'), { text: 'hello', imageUrl: 'fsphoto:pair/d' });
      await batch.commit();
    });
    const { file, json } = await exported();
    expect(Object.keys(file)).toEqual(['format', 'version', 'exportedAt', 'coupleId', 'couple', 'records', 'photoData', 'missingPhotos', 'externalPhotos']);
    expect(file).toMatchObject({ format: 'twowo-couple-export', version: 1, coupleId: 'pair', couple: { memberIds: ['a', 'b'], anniversaryDate: null } });
    expect(file.records.calendarEvents).toHaveLength(206);
    expect(file.records.messages).toEqual([{ id: 'm', text: 'hello', imageUrl: 'fsphoto:pair/d' }]);
    expect(file.records.moodChecks).toEqual([]);
    expect(file.photoData).toEqual({ 'fsphoto:pair/d': { data: 'QUJD', width: 1, height: 1 } });
    expect(json).not.toContain('PRIVATE');
    expect(file.records.users).toBeUndefined();
    expect(file.records.userTokens).toBeUndefined();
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
    const { file, json } = await exported();
    expect(Object.keys(file.photoData).sort()).toEqual(['cell', 'd', 'moment', 'wish'].map(id => `fsphoto:pair/${id}`));
    expect(json).not.toContain('HIDDEN_WISH');
  });

  it('[BR-2] 누락·잘못된 참조·외부 사진을 별도 목록으로 알리고 파일에도 적는다', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await Promise.all([
        setDoc(doc(db, 'foodLogs/missing'), { coupleId: 'pair', photoUrl: 'fsphoto:pair/missing' }),
        setDoc(doc(db, 'photos/bad'), { coupleId: 'pair', originalUrl: 'fsphoto:other/d' }),
        setDoc(doc(db, 'photos/old'), { coupleId: 'pair', originalUrl: 'https://example.test/old.jpg' }),
      ]);
    });
    const { file, leftOut } = await exported();
    expect(leftOut.missingPhotos.sort()).toEqual(['fsphoto:other/d', 'fsphoto:pair/missing']);
    expect(leftOut.externalPhotos).toEqual(['https://example.test/old.jpg']);
    expect(file.missingPhotos.sort()).toEqual(leftOut.missingPhotos);
    expect(file.externalPhotos).toEqual(leftOut.externalPhotos);
  });

  it.each(['outsider', 'disabled', 'disconnected'])('[BR-1] %s 상태는 내보내기를 거부한다', async state => {
    if (state === 'outsider') currentDb = env.authenticatedContext('outsider').firestore() as unknown as Firestore;
    else await env.withSecurityRulesDisabled(ctx => setDoc(
      doc(ctx.firestore(), state === 'disabled' ? 'users/a' : 'couples/pair'),
      state === 'disabled' ? { accessDisabled: true } : { status: 'disconnected' }, { merge: true },
    ));
    await expect(exported(state === 'outsider' ? 'outsider' : 'a')).rejects.toThrow();
  });

  it('[BR-3][regression] 한 종류가 1,000개를 넘고 사진이 8백만 자를 넘어도 빠짐없이 담는다', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      for (let offset = 0; offset < 1200; offset += 300) { // 200개씩 여섯 쪽으로 딱 떨어진다
        const batch = writeBatch(db);
        for (let i = offset; i < offset + 300; i++) batch.set(doc(db, `couples/pair/messages/m-${i}`), { text: `"${i}"\n번째` });
        await batch.commit();
      }
      for (let i = 0; i < 25; i++) {
        await setDoc(doc(db, `photos/large-${i}`), { coupleId: 'pair', originalUrl: `fsphoto:pair/large-${i}` });
        await setDoc(doc(db, `couples/pair/photoData/large-${i}`), { data: String.fromCharCode(65 + i).repeat(400_000) });
      }
    });
    const { file, leftOut } = await exported();
    const messages: { id: string; text: string }[] = file.records.messages;
    expect(new Set(messages.map(m => m.id)).size).toBe(1200);
    expect(messages.every(m => m.text === `"${m.id.slice(2)}"\n번째`)).toBe(true);
    expect(file.records.photos).toHaveLength(26);
    expect(Object.keys(file.photoData)).toHaveLength(26);
    for (let i = 0; i < 25; i++) expect(file.photoData[`fsphoto:pair/large-${i}`].data === String.fromCharCode(65 + i).repeat(400_000)).toBe(true);
    expect(leftOut).toEqual({ missingPhotos: [], externalPhotos: [] });
  });

  it('[BR-2] 연결을 새로 맺으면 답을 기다리던 읽기가 unavailable 로 끝나고, 다시 읽으면 답이 온다', async () => {
    const failed: string[] = [];
    const reading = steadily(() => getDocFromServer(doc(currentDb, 'calendarEvents/e')).catch(error => { failed.push(error.code); throw error; }));
    await disableNetwork(currentDb);
    await enableNetwork(currentDb);
    expect((await reading).data()?.title).toBe('shared event');
    expect(failed).toEqual(['unavailable']);
  });

  it('[BR-3] 내보내며 연결을 새로 맺어도, 다른 화면이 보고 있던 기록은 이어서 바뀐다', async () => {
    const seen: string[] = [];
    let changed = () => {};
    const until = async (title: string) => { while (seen.at(-1) !== title) await new Promise<void>(resolve => { changed = resolve; }); };
    const stop = onSnapshot(query(collection(currentDb, 'calendarEvents'), where('coupleId', '==', 'pair')), snap => { seen.push(snap.docs[0]?.data().title); changed(); });
    const rename = (title: string) => env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'calendarEvents/e'), { title }, { merge: true }));
    try {
      await until('shared event');
      await exported();
      await rename('after export');
      await until('after export');
      expect(new Set(seen)).toEqual(new Set(['shared event', 'after export']));
    } finally { stop(); }
  });

  it('[BR-3] 기록과 사진을 합쳐 상한을 넘으면 잘린 파일 대신 오류를 반환한다', async () => {
    // 일정 1, 사진 기록 1, 사진 원본 1
    await expect(exported('a', 1)).rejects.toThrow('기록이 많아');
    await expect(exported('a', 2)).rejects.toThrow('기록이 많아');
    expect(Object.keys((await exported('a', 3)).file.photoData)).toHaveLength(1);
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
