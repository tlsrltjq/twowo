import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, deleteDoc, doc, Firestore, getDoc, getDocs, getFirestore, setDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

import { firestoreFaultProxy } from './fixtures/firestoreFaultProxy';

let currentDb: Firestore;
jest.mock('../../core/config/firebase', () => ({ get db() { return currentDb; }, auth: { currentUser: { uid: 'a' } }, storage: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn(async () => ({ base64: 'QUJD', width: 10, height: 10 })) }));
import { deleteEvent } from '../../core/calendar/deleteEvent';
import { uploadPhoto } from '../../core/storage/upload';
import { sendImageMessage } from '../../features/chat';
import { deleteFood, setMealPhoto } from '../../features/daily-food';

let env: RulesTestEnvironment;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});

describe('사진 재시도·동시 작업', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'calendarEvents/e'), { title: 'event' }, { merge: true }));
  });
  it('같은 전송 ID로 재시도해도 메시지와 사진은 하나만 남는다', async () => {
    await sendImageMessage('pair', 'a', { uri: 'file:///test.jpg' }, 'retry-1');
    await sendImageMessage('pair', 'a', { uri: 'file:///test.jpg' }, 'retry-1');
    expect(await photoCount()).toBe(1);
    expect((await getDocs(collection(currentDb, 'couples/pair/messages'))).size).toBe(1);
  });
  it('같은 업로드 ID로 재시도해도 일정 사진은 하나만 남는다', async () => {
    const ctx = { coupleId: 'pair', eventId: 'e', currentPhotoCount: 0, operationId: 'retry-photo' };
    const first = await uploadPhoto('file:///test.jpg', ctx);
    expect(await uploadPhoto('file:///test.jpg', { ...ctx, currentPhotoCount: 20 })).toEqual(first);
    expect(await photoCount()).toBe(1);
  });
  it('동시에 사진 두 장을 올려도 최신 개수를 검사해 20장을 넘지 않는다', async () => {
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'calendarEvents/e'), { photoIds: Array.from({ length: 19 }, (_, i) => `old${i}`) }, { merge: true }));
    const results = await Promise.allSettled([1, 2].map(() => uploadPhoto('file:///test.jpg', { coupleId: 'pair', eventId: 'e', currentPhotoCount: 19 })));
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect((await getDoc(doc(currentDb, 'calendarEvents/e'))).data()?.photoIds).toHaveLength(20);
    expect(await photoCount()).toBe(1);
  });
  it('사진 업로드와 일정 삭제가 겹쳐도 고아 원본·메타가 남지 않는다', async () => {
    await Promise.allSettled([uploadPhoto('file:///test.jpg', { coupleId: 'pair', eventId: 'e', currentPhotoCount: 0 }), deleteEvent('e')]);
    expect((await getDoc(doc(currentDb, 'calendarEvents/e'))).exists()).toBe(false);
    expect(await photoCount()).toBe(0);
    await env.withSecurityRulesDisabled(async ctx => expect((await getDocs(collection(ctx.firestore(), 'photos'))).size).toBe(0));
  });
  it('같은 식사 칸을 동시에 바꿔도 마지막 사진만 보관하고 삭제 시 함께 정리한다', async () => {
    await Promise.all([setMealPhoto('pair', 'a', 'lunch', 'file:///a.jpg'), setMealPhoto('pair', 'a', 'lunch', 'file:///b.jpg')]);
    expect(await photoCount()).toBe(1);
    let foodId = '';
    await env.withSecurityRulesDisabled(async ctx => { foodId = (await getDocs(collection(ctx.firestore(), 'foodLogs'))).docs[0]!.id; });
    await deleteFood(foodId);
    expect(await photoCount()).toBe(0);
  });
  it('오프라인 업로드는 일부 저장 없이 실패하고 연결 복구 후 재시도할 수 있다', async () => {
    const proxy = await firestoreFaultProxy(`${host}:${port}`);
    const app = initializeApp({ projectId: 'demo-coupleapp', apiKey: 'local-emulator-only' }, 'photo-offline');
    currentDb = getFirestore(app);
    connectFirestoreEmulator(currentDb, '127.0.0.1', proxy.port, { mockUserToken: { sub: 'a' } });
    try {
      proxy.state.fault = 'offline';
      await expect(uploadPhoto('file:///test.jpg', { coupleId: 'pair', eventId: 'e', currentPhotoCount: 0 })).rejects.toMatchObject({ code: 'unavailable' });
      expect(proxy.state.rejected).toBeGreaterThan(0);
      expect(await photoCount()).toBe(0);
      proxy.state.fault = 'none';
      await uploadPhoto('file:///test.jpg', { coupleId: 'pair', eventId: 'e', currentPhotoCount: 0 });
      expect(await photoCount()).toBe(1);
    } finally { await deleteApp(app); proxy.close(); }
  }, 60000);

  it('저장은 됐지만 성공 응답이 유실된 뒤 클라이언트를 다시 만들어도 중복 저장하지 않는다', async () => {
    const proxy = await firestoreFaultProxy(`${host}:${port}`);
    const first = initializeApp({ projectId: 'demo-coupleapp', apiKey: 'local-emulator-only' }, 'photo-lost-ack');
    currentDb = getFirestore(first);
    connectFirestoreEmulator(currentDb, '127.0.0.1', proxy.port, { mockUserToken: { sub: 'a' } });
    const input = { coupleId: 'pair', eventId: 'e', currentPhotoCount: 0, operationId: 'lost-ack' };
    try {
      proxy.state.fault = 'dropCommitReply';
      await expect(uploadPhoto('file:///test.jpg', input)).rejects.toMatchObject({ code: 'unavailable' });
      expect(proxy.state.rejected).toBeGreaterThan(0);
      expect(await photoCount()).toBe(1);
    } finally { await deleteApp(first); proxy.close(); }
    currentDb = env.authenticatedContext('a').firestore() as unknown as Firestore;
    await uploadPhoto('file:///test.jpg', input);
    expect(await photoCount()).toBe(1);
    expect((await getDoc(doc(currentDb, 'calendarEvents/e'))).data()?.photoIds).toEqual(['lost-ack']);
  }, 60000);
});
afterAll(async () => { await env.clearFirestore(); await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await Promise.all([
      setDoc(doc(db, 'users/a'), { coupleId: 'pair' }), setDoc(doc(db, 'users/b'), { coupleId: 'pair' }),
      setDoc(doc(db, 'couples/pair'), { status: 'active', memberIds: ['a', 'b'] }),
      setDoc(doc(db, 'calendarEvents/e'), { coupleId: 'pair', createdBy: 'a', title: '', type: 'date', photoIds: [] }),
    ]);
  });
  currentDb = env.authenticatedContext('a').firestore() as unknown as Firestore;
});
async function photoCount() {
  let count = 0;
  await env.withSecurityRulesDisabled(async ctx => { count = (await getDocs(collection(ctx.firestore(), 'couples/pair/photoData'))).size; });
  return count;
}

describe('[regression] interrupted photo writes', () => {
  it('일정 갱신 거부 시 사진 원본과 메타도 남지 않는다', async () => {
    await expect(uploadPhoto('file:///test.jpg', { coupleId: 'pair', eventId: 'e', currentPhotoCount: 0 })).rejects.toThrow();
    expect(await photoCount()).toBe(0);
    await env.withSecurityRulesDisabled(async ctx => expect((await getDocs(collection(ctx.firestore(), 'photos'))).size).toBe(0));
  });
  it('메시지 쓰기 거부 시 사진 원본도 남지 않는다', async () => {
    // 기록 생성만 거부하는 서버 오류를 주입한다. 실제 서비스 함수의 두 쓰기 순서를 검증한다.
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'users/a'), { coupleId: 'pair', accessDisabled: false }));
    const rules = readFileSync(join(__dirname, '../../firestore.rules'), 'utf8').replace(
      'allow create: if isMyCouple(coupleId)\n                      && request.resource.data.senderId',
      'allow create: if false\n                      && request.resource.data.senderId',
    );
    const isolated = await initializeTestEnvironment({ projectId: 'demo-photo-failure', firestore: { host, port: Number(port), rules } });
    try {
      await isolated.withSecurityRulesDisabled(async ctx => {
        await setDoc(doc(ctx.firestore(), 'users/a'), { coupleId: 'pair' });
        await setDoc(doc(ctx.firestore(), 'couples/pair'), { status: 'active', memberIds: ['a', 'b'] });
      });
      currentDb = isolated.authenticatedContext('a').firestore() as unknown as Firestore;
      await expect(sendImageMessage('pair', 'a', { uri: 'file:///test.jpg' })).rejects.toThrow();
      await isolated.withSecurityRulesDisabled(async ctx => expect((await getDocs(collection(ctx.firestore(), 'couples/pair/photoData'))).size).toBe(0));
    } finally { await isolated.clearFirestore(); await isolated.cleanup(); }
  });
  it('식사 사진의 잘못된 참조를 발견하면 기록 삭제를 중단한다', async () => {
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'foodLogs/f'), { coupleId: 'pair', userId: 'a', photoUrl: 'fsphoto:other/d' }));
    await expect(deleteFood('f')).rejects.toThrow();
    expect((await getDoc(doc(currentDb, 'foodLogs/f'))).exists()).toBe(true);
  });
  it.each(['wishlistItems', 'firstMoments', 'foodLogs'])('해제 후 %s 기록도 삭제할 수 없다', async name => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), `${name}/old`), { coupleId: 'pair', addedBy: 'a', userId: 'a' });
      await setDoc(doc(ctx.firestore(), 'couples/pair'), { status: 'disconnected' }, { merge: true });
    });
    await expect(deleteDoc(doc(currentDb, name, 'old'))).rejects.toThrow();
  });
});
