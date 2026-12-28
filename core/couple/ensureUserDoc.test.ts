import { ensureUserDoc } from './index';
jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../config/firebase', () => ({ db: {} }));

const { resetMockDb, seedMockDb, getMockDb } = require('../../__mocks__/firebase');

describe('ensureUserDoc', () => {
  beforeEach(() => resetMockDb());

  it('[BR-1] 로그인 직후 users 문서 자동 생성, coupleId=null', async () => {
    await ensureUserDoc('uid1', '테스트유저');
    const db = getMockDb();
    const user = db.get('users/uid1')!;
    expect(user.coupleId).toBeNull();
    expect(user.id).toBe('uid1');
    expect(user.displayName).toBe('테스트유저');
  });

  it('[BR-1] 이미 coupleId가 있는 경우 덮어쓰지 않음', async () => {
    seedMockDb('users/uid1', { id: 'uid1', displayName: '기존유저', coupleId: 'couple123' });
    await ensureUserDoc('uid1', '기존유저');
    const db = getMockDb();
    expect(db.get('users/uid1')!.coupleId).toBe('couple123');
  });

  it('[BR-1][회귀] 앱에서 바꾼 이름은 다시 로그인해도 가입할 때 이름으로 돌아가지 않는다', async () => {
    await ensureUserDoc('uid2', '가입이름');
    seedMockDb('users/uid2', { ...getMockDb().get('users/uid2'), displayName: '바꾼이름' });
    await ensureUserDoc('uid2', '가입이름');
    expect(getMockDb().get('users/uid2')!.displayName).toBe('바꾼이름');
  });

  it('[BR-1] 이름이 비어 있는 문서는 로그인한 이름으로 채운다', async () => {
    seedMockDb('users/uid3', { id: 'uid3', displayName: ' ', coupleId: 'c' });
    await ensureUserDoc('uid3', '하늘');
    expect(getMockDb().get('users/uid3')).toMatchObject({ displayName: '하늘', coupleId: 'c' });
  });

  it('[BR-1] 이름과 이어진 커플을 돌려준다. 이름이 없으면 빈 글자다', async () => {
    expect(await ensureUserDoc('uid4', '')).toEqual({ name: '', coupleId: null, deleting: false });
    seedMockDb('users/uid4', { id: 'uid4', displayName: ' 하늘 ', coupleId: 'c' });
    expect(await ensureUserDoc('uid4', '옛이름')).toEqual({ name: '하늘', coupleId: 'c', deleting: false });
  });

  it('[BR-A3] 지우던 계정은 알리기만 하고 프로필을 되살리지 않는다', async () => {
    const mark = { id: 'uid5', coupleId: null, deletionRequestedAt: new Date() };
    seedMockDb('users/uid5', mark);
    expect(await ensureUserDoc('uid5', '하늘')).toEqual({ name: '', coupleId: null, deleting: true });
    expect(getMockDb().get('users/uid5')).toEqual(mark);
  });
});
