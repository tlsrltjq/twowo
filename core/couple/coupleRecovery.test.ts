import { getUserCoupleId, joinByCode } from './index';

jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../config/firebase', () => ({ db: {} }));
const { resetMockDb, seedMockDb, getMockDb } = require('../../__mocks__/firebase');

describe('[regression] disconnected couple recovery', () => {
  beforeEach(() => resetMockDb());

  it('clears a disconnected couple reference so an account can connect again', async () => {
    seedMockDb('users/alice', { id: 'alice', coupleId: 'old' });
    seedMockDb('couples/old', { id: 'old', memberIds: ['alice', 'bob'], status: 'disconnected' });
    expect(await getUserCoupleId('alice')).toBeNull();
    expect(getMockDb().get('users/alice').coupleId).toBeNull();
    expect(getMockDb().get('couples/old').memberIds).toEqual(['alice', 'bob']);
  });

  it('clears a reference to a deleted couple', async () => {
    seedMockDb('users/alice', { id: 'alice', coupleId: 'missing' });
    expect(await getUserCoupleId('alice')).toBeNull();
    expect(getMockDb().get('users/alice').coupleId).toBeNull();
  });

  it('keeps an active couple reference', async () => {
    seedMockDb('users/alice', { id: 'alice', coupleId: 'active' });
    seedMockDb('couples/active', { id: 'active', memberIds: ['alice', 'bob'], status: 'active' });
    expect(await getUserCoupleId('alice')).toBe('active');
  });

  it('rejects joining when the invitation points to a disconnected couple', async () => {
    seedMockDb('users/bob', { id: 'bob', coupleId: null });
    seedMockDb('couples/old', { id: 'old', memberIds: ['alice'], status: 'disconnected' });
    seedMockDb('invitations/ABC123', { coupleId: 'old', createdBy: 'alice', expiresAt: { toMillis: () => Date.now() + 10000 } });
    await expect(joinByCode('bob', 'ABC123')).rejects.toMatchObject({ reason: 'not_found' });
    expect(getMockDb().get('users/bob').coupleId).toBeNull();
  });
});
