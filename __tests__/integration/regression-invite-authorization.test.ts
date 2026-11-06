import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { join } from 'path';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? 'localhost:8080').split(':');
let env: RulesTestEnvironment;
const code = 'ABC234';
const pair = 'waiting-pair';

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-coupleapp', firestore: {
    host, port: Number(port), rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
  } });
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'alice'), { id: 'alice', coupleId: pair, activeInviteCode: code });
    for (const uid of ['bob', 'carol']) await setDoc(doc(db, 'users', uid), { id: uid, coupleId: null });
    await setDoc(doc(db, 'couples', pair), { memberIds: ['alice'], status: 'active', createdAt: new Date() });
    await setDoc(doc(db, 'invitations', code), {
      coupleId: pair, createdBy: 'alice', createdAt: new Date(), expiresAt: new Date(Date.now() + 3600000),
    });
    await setDoc(doc(db, 'calendarEvents', 'private'), { coupleId: pair, title: 'private' });
  });
});
afterAll(async () => { await env.clearFirestore(); await env.cleanup(); });

function joinAttempt(uid = 'bob', options: { consume?: boolean; link?: boolean; extra?: boolean } = {}) {
  const db = env.authenticatedContext(uid).firestore();
  const batch = writeBatch(db);
  batch.update(doc(db, 'couples', pair), { memberIds: ['alice', uid], ...(options.extra ? { anniversaryDate: new Date() } : {}) });
  if (options.link !== false) batch.update(doc(db, 'users', uid), { coupleId: pair });
  if (options.consume !== false) batch.update(doc(db, 'invitations', code), { usedBy: uid });
  return batch.commit();
}

describe('[regression] 서버가 초대와 합류를 함께 검증한다', () => {
  it('[BR-5] 내부 ID만 알고 초대 사용 없이 합류할 수 없다', async () => {
    await assertFails(joinAttempt('bob', { consume: false }));
    await assertFails(getDoc(doc(env.authenticatedContext('bob').firestore(), 'calendarEvents', 'private')));
  });
  it('[BR-5] 유효한 초대 사용과 멤버·사용자 변경이 함께 성공한다', async () => {
    await assertSucceeds(joinAttempt());
    const db = env.authenticatedContext('bob').firestore();
    await assertSucceeds(getDoc(doc(db, 'calendarEvents', 'private')));
    await assertSucceeds(deleteDoc(doc(db, 'invitations', code)));
  });
  it.each(['expired', 'used', 'revoked', 'wrong-owner', 'wrong-couple', 'owner-left', 'disconnected', 'already-connected'])(
    '[BR-3~8] %s 초대로 직접 요청해도 거부한다', async kind => {
      await env.withSecurityRulesDisabled(async ctx => {
        const db = ctx.firestore();
        if (kind === 'expired') await updateDoc(doc(db, 'invitations', code), { expiresAt: new Date(0) });
        if (kind === 'used') await updateDoc(doc(db, 'invitations', code), { usedBy: 'carol' });
        if (kind === 'revoked') await updateDoc(doc(db, 'users', 'alice'), { activeInviteCode: 'NEW234' });
        if (kind === 'wrong-owner') await updateDoc(doc(db, 'invitations', code), { createdBy: 'carol' });
        if (kind === 'wrong-couple') await updateDoc(doc(db, 'invitations', code), { coupleId: 'elsewhere' });
        if (kind === 'owner-left') await updateDoc(doc(db, 'users', 'alice'), { coupleId: null });
        if (kind === 'disconnected') await updateDoc(doc(db, 'couples', pair), { status: 'disconnected' });
        if (kind === 'already-connected') await updateDoc(doc(db, 'users', 'bob'), { coupleId: 'elsewhere' });
      });
      await assertFails(joinAttempt());
    },
  );
  it('[BR-5] 초대만 사용 처리해 다른 사람의 연결을 방해할 수 없다', async () => {
    await assertFails(updateDoc(doc(env.authenticatedContext('bob').firestore(), 'invitations', code), { usedBy: 'bob' }));
  });
  it('[BR-5] 사용자 연결 누락과 커플의 다른 필드 변조를 거부한다', async () => {
    await assertFails(joinAttempt('bob', { link: false }));
    await assertFails(joinAttempt('bob', { extra: true }));
  });
  it('[BR-6] 본인을 두 번째 멤버로 중복 추가할 수 없다', async () => {
    await assertFails(joinAttempt('alice'));
  });
  it('[BR-7] 활성 연결 참조만 지워 미연결 사용자로 위장할 수 없다', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertFails(updateDoc(doc(db, 'users', 'alice'), { coupleId: null }));
  });
  it('[BR-8] 두 사람이 동시에 합류해도 한 사람만 성공한다', async () => {
    const results = await Promise.allSettled([joinAttempt('bob'), joinAttempt('carol')]);
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
  });
  it('[보안] 차단 계정은 기존 인증 상태에서도 읽기·쓰기·초대가 거부된다', async () => {
    const db = env.authenticatedContext('alice').firestore();
    await assertSucceeds(getDoc(doc(db, 'calendarEvents', 'private')));
    await env.withSecurityRulesDisabled(async ctx => {
      await updateDoc(doc(ctx.firestore(), 'users', 'alice'), { accessDisabled: true });
    });
    await assertFails(getDoc(doc(db, 'calendarEvents', 'private')));
    await assertFails(getDoc(doc(db, 'invitations', code)));
    await assertFails(updateDoc(doc(db, 'users', 'alice'), { accessDisabled: false }));
    await assertFails(deleteDoc(doc(db, 'users', 'alice')));
  });
  it('[보안] 일반 사용자가 관리자 접근 차단 필드를 변경할 수 없다', async () => {
    const db = env.authenticatedContext('bob').firestore();
    await assertFails(updateDoc(doc(db, 'users', 'bob'), { accessDisabled: false }));
  });
});
