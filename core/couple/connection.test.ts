import { getMockDb, resetMockDb, seedMockDb, setMockOffline } from '../../__mocks__/firebase';
import { readConnection } from './connection';
import { disconnectCouple, restoreCouple } from './disconnect';

jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../config/firebase', () => ({ db: {} }));

const pair = (patch: Record<string, unknown> = {}) => seedMockDb('couples/pair', { memberIds: ['alice', 'bob'], status: 'active', ...patch });
const couple = () => getMockDb().get('couples/pair')!;

beforeEach(() => { resetMockDb(); setMockOffline(false); });
afterEach(() => setMockOffline(false));

describe('지금 연결을 묻는다', () => {
  it('[BR-10] 초대만 만들고 혼자 기다리는 것은 연결이 아니다', async () => {
    pair({ memberIds: ['alice'] });
    expect(await readConnection('pair')).toEqual({ coupleId: null, ended: null });
    pair();
    expect(await readConnection('pair')).toEqual({ coupleId: 'pair', ended: null });
  });

  it('[BR-D4] 끊긴 연결은 누가 끊었는지와 함께 알리고, 아무것도 고치지 않는다', async () => {
    seedMockDb('users/alice', { id: 'alice', coupleId: 'pair' });
    pair({ status: 'disconnected', disconnectedBy: 'bob' });
    const before = getMockDb();
    expect(await readConnection('pair')).toEqual({ coupleId: null, ended: { coupleId: 'pair', by: 'bob' } });
    expect(getMockDb()).toEqual(before);
  });

  it('연결한 적이 없거나 커플 문서가 없어졌으면 연결이 없다', async () => {
    expect(await readConnection(null)).toEqual({ coupleId: null, ended: null });
    expect(await readConnection('missing')).toEqual({ coupleId: null, ended: null });
  });
});

describe('끊기와 되돌리기', () => {
  it('[BR-D1] 문서를 지우지 않고 끊은 사람과 때를 적는다', async () => {
    pair({ anniversaryDate: 'keep' });
    await disconnectCouple('alice', 'pair');
    expect(couple()).toMatchObject({ status: 'disconnected', disconnectedBy: 'alice', memberIds: ['alice', 'bob'], anniversaryDate: 'keep' });
    expect(couple().disconnectedAt).toBeInstanceOf(Date);
  });

  it('[BR-D1] 상대가 먼저 끊었으면 끊은 사람을 바꾸지 않는다', async () => {
    pair({ status: 'disconnected', disconnectedBy: 'bob' });
    await disconnectCouple('alice', 'pair');
    expect(couple().disconnectedBy).toBe('bob');
  });

  it('[BR-D4] 끊은 사람이 되돌리면 끊은 흔적 없이 이어진다', async () => {
    pair();
    await disconnectCouple('alice', 'pair');
    await restoreCouple('alice', 'pair');
    expect(couple()).toEqual({ memberIds: ['alice', 'bob'], status: 'active' });
    await expect(restoreCouple('alice', 'pair')).resolves.toBeUndefined(); // 두 번 눌러도 같다
  });

  it('[BR-D4] 상대가 끊은 연결은 내가 되돌리지 못한다', async () => {
    pair({ status: 'disconnected', disconnectedBy: 'bob' });
    await expect(restoreCouple('alice', 'pair')).rejects.toThrow('되돌릴 수 없는');
    expect(couple().status).toBe('disconnected');
  });
});
