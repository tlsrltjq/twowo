import { getMockDb, resetMockDb, seedMockDb } from '../../__mocks__/firebase';
import { createInvite, joinByCode, myInvite } from './index';

jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../config/firebase', () => ({ db: {} }));

const HOUR = 3_600_000;
const at = (path: string) => getMockDb().get(path);
/** alice 는 혼자 초대를 기다리고, bob 도 초대를 만들었다 */
beforeEach(() => {
  resetMockDb();
  seedMockDb('users/alice', { id: 'alice', coupleId: 'pair', activeInviteCode: 'ABC234' });
  seedMockDb('couples/pair', { memberIds: ['alice'], status: 'active' });
  seedMockDb('invitations/ABC234', { coupleId: 'pair', createdBy: 'alice', expiresAt: new Date(Date.now() + HOUR) });
  seedMockDb('users/bob', { id: 'bob', coupleId: 'solo', activeInviteCode: 'BCD345' });
  seedMockDb('couples/solo', { memberIds: ['bob'], status: 'active' });
  seedMockDb('invitations/BCD345', { coupleId: 'solo', createdBy: 'bob', expiresAt: new Date(Date.now() + HOUR) });
});

describe('이미 만든 코드', () => {
  it('[regression] [BR-3] 다시 들어와도 만들어 둔 코드와 만료 시각을 그대로 돌려준다', async () => {
    const made = await createInvite('alice');
    expect(await myInvite('alice')).toEqual({ code: made.code, expiresAt: made.expiresAt, coupleId: 'pair' });
    expect(made.code).not.toBe('ABC234');
    expect(at('invitations/ABC234')).toBeUndefined();
  });

  it('[BR-4] 만료된 코드도 돌려준다(화면이 만료를 알린다)', async () => {
    seedMockDb('invitations/ABC234', { coupleId: 'pair', createdBy: 'alice', expiresAt: new Date(Date.now() - HOUR) });
    expect((await myInvite('alice'))!.expiresAt.getTime()).toBeLessThan(Date.now());
  });

  it('쓴 코드, 지워진 코드, 앞 연결의 코드는 없는 것으로 본다', async () => {
    seedMockDb('invitations/ABC234', { coupleId: 'pair', createdBy: 'alice', expiresAt: new Date(Date.now() + HOUR), usedBy: 'bob' });
    expect(await myInvite('alice')).toBeNull();
    seedMockDb('users/alice', { id: 'alice', coupleId: 'other', activeInviteCode: 'BCD345' });
    expect(await myInvite('alice')).toBeNull();
    seedMockDb('users/alice', { id: 'alice', coupleId: null });
    expect(await myInvite('alice')).toBeNull();
  });
});

describe('둘 다 초대를 만들었을 때', () => {
  it('[BR-11] 상대 코드를 넣으면 내 초대를 거두고 바로 연결된다', async () => {
    await expect(joinByCode('bob', 'ABC234')).resolves.toEqual({ coupleId: 'pair' });
    expect(at('couples/pair')!.memberIds).toEqual(['alice', 'bob']);
    expect(at('users/bob')!.coupleId).toBe('pair');
    expect(at('couples/solo')!.status).toBe('disconnected');
    expect(at('invitations/BCD345')).toBeUndefined();
  });

  it('[BR-11] 상대가 내 코드로 먼저 들어왔으면 그 연결을 지킨다', async () => {
    seedMockDb('couples/solo', { memberIds: ['bob', 'carol'], status: 'active' });
    await expect(joinByCode('bob', 'ABC234')).rejects.toMatchObject({ reason: 'already_joined' });
    expect(at('couples/solo')).toEqual({ memberIds: ['bob', 'carol'], status: 'active' });
    expect(at('users/bob')!.coupleId).toBe('solo');
  });
});

describe('끊긴 뒤 새 연결', () => {
  beforeEach(() => {
    seedMockDb('users/bob', { id: 'bob', coupleId: 'old' });
    seedMockDb('couples/old', { memberIds: ['bob', 'carol'], status: 'disconnected', disconnectedBy: 'bob' });
  });

  it.each([['없는 코드', 'ZZZZZZ', 'not_found'], ['내 코드', 'MINE22', 'self'], ['만료된 코드', 'LATE22', 'expired'], ['끊긴 초대', 'GONE22', 'not_found']])(
    '[BR-D4] %s를 넣으면 끊긴 연결을 잊지 않아 아직 되돌릴 수 있다', async (_name, code, reason) => {
      seedMockDb('invitations/MINE22', { coupleId: 'x', createdBy: 'bob', expiresAt: new Date(Date.now() + HOUR) });
      seedMockDb('invitations/LATE22', { coupleId: 'pair', createdBy: 'alice', expiresAt: new Date(Date.now() - HOUR) });
      seedMockDb('invitations/GONE22', { coupleId: 'closed', createdBy: 'alice', expiresAt: new Date(Date.now() + HOUR) });
      seedMockDb('couples/closed', { memberIds: ['alice'], status: 'disconnected' });
      const before = getMockDb();
      await expect(joinByCode('bob', code)).rejects.toMatchObject({ reason });
      expect(getMockDb()).toEqual(before);
    },
  );

  it('[BR-D4] 맞는 코드로 새로 연결하면 끊긴 연결은 그대로 두고 잊는다', async () => {
    await joinByCode('bob', 'ABC234');
    expect(at('users/bob')!.coupleId).toBe('pair');
    expect(at('couples/old')).toEqual({ memberIds: ['bob', 'carol'], status: 'disconnected', disconnectedBy: 'bob' });
  });

  it('[BR-0] 새 코드를 만들면 새 연결이 끊긴 연결을 대신한다', async () => {
    const { coupleId } = await createInvite('bob');
    expect(coupleId).not.toBe('old');
    expect(at('users/bob')!.coupleId).toBe(coupleId);
    expect(at(`couples/${coupleId}`)!.memberIds).toEqual(['bob']);
  });
});
