import { getMockDb, resetMockDb, seedMockDb } from '../../__mocks__/firebase';
import { cancelPendingInvite, getConnectedCoupleId } from './index';

jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../config/firebase', () => ({ db: {} }));

beforeEach(() => {
  resetMockDb();
  seedMockDb('users/alice', { id: 'alice', coupleId: 'pair', activeInviteCode: 'ABC234' });
  seedMockDb('couples/pair', { memberIds: ['alice'], status: 'active' });
  seedMockDb('invitations/ABC234', { coupleId: 'pair', createdBy: 'alice' });
});

it('[BR-10] 초대만 만든 상태는 재로그인해도 연결 완료가 아니다', async () => {
  expect(await getConnectedCoupleId('alice')).toBeNull();
  expect(getMockDb().get('users/alice')?.coupleId).toBe('pair');
  seedMockDb('couples/pair', { memberIds: ['alice', 'bob'], status: 'active' });
  expect(await getConnectedCoupleId('alice')).toBe('pair');
});
it('[BR-11] 내 대기 초대를 취소하고 상대방 코드 입력을 준비한다', async () => {
  await cancelPendingInvite('alice');
  expect(getMockDb().get('users/alice')?.coupleId).toBeNull();
  expect(getMockDb().get('couples/pair')?.status).toBe('disconnected');
  expect(getMockDb().has('invitations/ABC234')).toBe(false);
});
it('[BR-11] 이미 연결된 두 사람의 커플은 초대 취소로 끊지 않는다', async () => {
  seedMockDb('couples/pair', { memberIds: ['alice', 'bob'], status: 'active' });
  await expect(cancelPendingInvite('alice')).rejects.toThrow('대기 중인 내 초대');
  expect(getMockDb().get('couples/pair')?.status).toBe('active');
});
