import { getDocsFromServer, getMockDb, resetMockDb, seedMockDb, setDoc } from '../../../__mocks__/firebase';
import { addCandidate, cancelRound, castVote, DateCandidate, decidedId, drawOne, getVoteHistory, removeCandidate, resultLine, startNewRound, titleIn, VoteSession } from '../index';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('../../../core/config/firebase', () => ({ db: {} }));

const BOTH = ['u1', 'u2'];
const ESCAPE = { id: 'escape', title: '방탈출' };
const MOVIE = { id: 'movie', title: '영화관' };
const get = (path: string) => getMockDb().get(path)!;
const under = (prefix: string) => [...getMockDb()].filter(([path]) => path.startsWith(prefix));
const seedRound = (patch: Record<string, unknown> = {}) => seedMockDb('voteSessions/v1', { coupleId: 'c1', status: 'in_progress', choices: {}, startedAt: new Date(), ...patch });

beforeEach(() => resetMockDb());

describe('후보', () => {
  it('[BR-1] 앞뒤 공백을 떼고, 적은 사람과 함께 저장한다', async () => {
    await addCandidate('c1', 'u1', '  홍대  ');
    expect(under('dateCandidates/').map(([, d]) => d)).toEqual([expect.objectContaining({ coupleId: 'c1', title: '홍대', createdBy: 'u1' })]);
  });

  it('같은 ID 로 다시 저장해도 하나다', async () => {
    await addCandidate('c1', 'u1', '홍대', 'x');
    await addCandidate('c1', 'u1', '홍대', 'x');
    expect(under('dateCandidates/')).toHaveLength(1);
  });

  it('[BR-8] 하나만 지우고 다른 후보는 남긴다', async () => {
    seedMockDb('dateCandidates/a', { coupleId: 'c1', title: '한강' }); seedMockDb('dateCandidates/b', { coupleId: 'c1', title: '홍대' });
    await removeCandidate('a');
    expect(under('dateCandidates/').map(([path]) => path)).toEqual(['dateCandidates/b']);
  });
});

describe('고르기 시작', () => {
  it('[BR-3] 아무도 고르지 않은 라운드가 생기고, 후보 목록은 그대로다(BR-6)', async () => {
    seedMockDb('dateCandidates/a', { coupleId: 'c1', title: '한강' });
    const id = await startNewRound('c1', 'u1');
    expect(get(`voteSessions/${id}`)).toMatchObject({ coupleId: 'c1', status: 'in_progress', choices: {} });
    expect('pool' in get(`voteSessions/${id}`)).toBe(false);
    expect(under('dateCandidates/')).toHaveLength(1);
  });

  it('[BR-3] 이미 고르는 중이면 새로 만들지 않고 그 라운드에 함께한다', async () => {
    seedRound();
    expect(await startNewRound('c1', 'u1')).toBe('v1');
    expect(under('voteSessions/')).toHaveLength(1);
  });

  /** 없는 것을 확인하고 새로 만드는 그 사이에 상대의 라운드가 먼저 생겼다 */
  const partnerPresses = (startedAt: Date, choices: Record<string, string> = {}) => {
    const real = setDoc.getMockImplementation()!;
    setDoc.mockImplementationOnce(async (...args: Parameters<typeof setDoc>) => {
      seedMockDb('voteSessions/theirs', { coupleId: 'c1', status: 'in_progress', choices, startedAt });
      return real(...args);
    });
  };

  it('[regression] [BR-3] 둘이 함께 눌러 두 개가 생기면 나중 것만 남긴다. 먼저 것이 남으면 이번 고르기가 끝난 뒤에 다시 떠오른다', async () => {
    partnerPresses(new Date(Date.now() - 500));
    const id = await startNewRound('c1', 'u1');
    expect(get('voteSessions/theirs')).toMatchObject({ status: 'cancelled', cancelledBy: 'u1' });
    expect(get(`voteSessions/${id}`)['status']).toBe('in_progress');
    expect(id).not.toBe('theirs');
  });

  it('[regression] [BR-3] 내 것이 먼저였으면 내 것을 거두고 상대의 라운드에 함께한다', async () => {
    partnerPresses(new Date(Date.now() + 500));
    expect(await startNewRound('c1', 'u1')).toBe('theirs');
    expect(under('voteSessions/').map(([, r]) => r['status']).sort()).toEqual(['cancelled', 'in_progress']);
  });

  it('[regression] [BR-3] 내 것이 늦게 닿는 사이 상대가 이미 골랐으면, 고른 것을 버리지 않고 상대의 라운드에 함께한다', async () => {
    partnerPresses(new Date(Date.now() - 5000), { u2: 'escape' });
    expect(await startNewRound('c1', 'u1')).toBe('theirs');
    expect(get('voteSessions/theirs')).toMatchObject({ status: 'in_progress', choices: { u2: 'escape' } });
    expect(under('voteSessions/').map(([, r]) => r['status']).sort()).toEqual(['cancelled', 'in_progress']);
  });

  it('[regression] [BR-3] 겹쳤는지 볼 때 잠깐 끊겨도 다시 보고 하나만 남긴다', async () => {
    partnerPresses(new Date(Date.now() - 500));
    const real = getDocsFromServer.getMockImplementation()!;
    getDocsFromServer.mockImplementationOnce(real).mockRejectedValueOnce(Object.assign(new Error('unavailable'), { code: 'unavailable' }));
    await startNewRound('c1', 'u1');
    expect(under('voteSessions/').map(([, r]) => r['status']).sort()).toEqual(['cancelled', 'in_progress']);
  });

  it('[BR-3] 겹쳤는지 보지 못해도 시작은 된 것이다', async () => {
    const real = getDocsFromServer.getMockImplementation()!;
    getDocsFromServer.mockImplementationOnce(real).mockRejectedValueOnce(new Error('읽기 실패'));
    const id = await startNewRound('c1', 'u1');
    expect(get(`voteSessions/${id}`)['status']).toBe('in_progress');
  });

  it('[BR-12] 이 둘로 다시는 고를 수 있는 후보를 좁힌다', async () => {
    const id = await startNewRound('c1', 'u1', ['escape', 'movie']);
    expect(get(`voteSessions/${id}`)['pool']).toEqual(['escape', 'movie']);
  });
});

describe('고르기', () => {
  it('[BR-4] 한 사람만 고르면 공개하지 않는다', async () => {
    seedRound();
    await castVote('v1', 'u1', ESCAPE, BOTH);
    expect(get('voteSessions/v1')).toMatchObject({ status: 'in_progress', choices: { u1: 'escape' }, titles: { escape: '방탈출' } });
  });

  it('[BR-5] 두 사람이 모두 고르면 그 자리에서 공개된다', async () => {
    seedRound({ choices: { u1: 'escape' }, titles: { escape: '방탈출' } });
    await castVote('v1', 'u2', MOVIE, BOTH);
    expect(get('voteSessions/v1')).toMatchObject({ status: 'revealed', choices: { u1: 'escape', u2: 'movie' }, titles: { escape: '방탈출', movie: '영화관' } });
    expect(get('voteSessions/v1')['revealedAt']).toBeTruthy();
  });

  it('[BR-9] 공개 전에는 바꿀 수 있고 마지막 것이 남는다', async () => {
    seedRound({ choices: { u1: 'escape' } });
    await castVote('v1', 'u1', MOVIE, BOTH);
    expect(get('voteSessions/v1')['choices']).toEqual({ u1: 'movie' });
  });

  it('답을 받지 못해 다시 눌러도 이미 저장된 선택이면 그대로 끝난다', async () => {
    seedRound({ status: 'revealed', choices: { u1: 'escape', u2: 'movie' } });
    await castVote('v1', 'u1', ESCAPE, BOTH);
    expect(get('voteSessions/v1')['status']).toBe('revealed');
  });

  it('없는 라운드는 실패한다', async () => {
    await expect(castVote('none', 'u1', ESCAPE, BOTH)).rejects.toThrow('session not found');
  });

  it('[BR-11] 그만두면 공개되지 않고 끝난다. 이미 공개됐으면 바꾸지 않는다', async () => {
    seedRound({ choices: { u2: 'escape' } });
    await cancelRound('v1', 'u1');
    expect(get('voteSessions/v1')).toMatchObject({ status: 'cancelled', cancelledBy: 'u1' });
    seedRound({ status: 'revealed' });
    await cancelRound('v1', 'u1');
    expect(get('voteSessions/v1')['status']).toBe('revealed');
  });
});

describe('[BR-12] 하나 뽑기', () => {
  it('두 사람이 고른 것 가운데 하나를 뽑는다', async () => {
    seedRound({ status: 'revealed', choices: { u1: 'escape', u2: 'movie' } });
    jest.spyOn(Math, 'random').mockReturnValue(0.99);
    await drawOne('v1');
    expect(get('voteSessions/v1')['drawnId']).toBe('movie');
    jest.restoreAllMocks();
  });

  it('이미 뽑혔으면 다시 뽑지 않는다', async () => {
    seedRound({ status: 'revealed', choices: { u1: 'escape', u2: 'movie' }, drawnId: 'escape' });
    jest.spyOn(Math, 'random').mockReturnValue(0.99);
    await drawOne('v1');
    expect(get('voteSessions/v1')['drawnId']).toBe('escape');
    jest.restoreAllMocks();
  });
});

describe('결과 읽기', () => {
  const round = (patch: Partial<VoteSession>): VoteSession => ({ id: 'v', status: 'revealed', choices: {}, titles: {}, pool: null, drawnId: null, startedAt: null, revealedAt: null, ...patch });
  const LIST: DateCandidate[] = [{ id: 'movie', title: '영화관', createdBy: 'u1', createdAt: new Date(0), pending: false }];

  it('같이 고른 곳이나 뽑힌 곳이 정해진 곳이고, 다르면 정해지지 않았다', () => {
    expect(decidedId(round({ choices: { u1: 'escape', u2: 'escape' } }))).toBe('escape');
    expect(decidedId(round({ choices: { u1: 'escape', u2: 'movie' } }))).toBeNull();
    expect(decidedId(round({ choices: { u1: 'escape', u2: 'movie' }, drawnId: 'movie' }))).toBe('movie');
  });

  it('[BR-8] 후보를 지운 뒤에도 결과에 이름이 남는다. 이름을 적어 두지 않던 예전 결과는 남은 후보에서 찾는다', () => {
    const result = round({ choices: { u1: 'escape', u2: 'movie' }, titles: { escape: '방탈출' } });
    expect(resultLine(result, LIST)).toBe('방탈출 / 영화관');
    expect(resultLine({ ...result, drawnId: 'escape' }, LIST)).toBe('방탈출');
    expect(titleIn(round({}), 'gone', LIST)).toBe('지워진 후보');
  });

  it('지난 결과에는 공개된 라운드만 나온다', async () => {
    seedRound({ status: 'cancelled' });
    seedMockDb('voteSessions/v2', { coupleId: 'c1', status: 'revealed', choices: { u1: 'a', u2: 'a' }, startedAt: new Date() });
    expect((await getVoteHistory('c1')).map(r => r.id)).toEqual(['v2']);
  });
});
