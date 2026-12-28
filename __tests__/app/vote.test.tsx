import '../../test-utils/mocks';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import DateDecisionScreen from '../../features/date-decision/DateDecisionScreen';
import { answerAlert, answerWrites, failNextWrite, failReads, holdWrites, renderApp, resetApp, restoreApp, router, seed, setClock, setOnline, stored, storedUnder, tap } from '../../test-utils/app';

const candidate = (id: string, title: string, by = 'u2', minute = 0) => seed(`dateCandidates/${id}`, { coupleId: 'c1', title, createdBy: by, createdAt: new Date(Date.UTC(2026, 11, 20, 0, minute)) });
const round = (id: string, patch: Record<string, unknown>) => seed(`voteSessions/${id}`, { coupleId: 'c1', status: 'in_progress', choices: {}, startedAt: new Date('2026-12-28T04:00:00Z'), ...patch });
const revealed = (id: string, mine: string, theirs: string, patch: Record<string, unknown> = {}) =>
  round(id, { status: 'revealed', choices: { u1: mine, u2: theirs }, titles: { escape: '방탈출', movie: '영화관' }, revealedAt: new Date('2026-12-28T04:30:00Z'), ...patch });
const two = () => { candidate('escape', '방탈출', 'u2', 1); candidate('movie', '영화관', 'u1', 2); };
const open = () => renderApp(<DateDecisionScreen />);
const button = (id: string) => screen.getByTestId(id).props;

let alert: jest.SpyInstance;
beforeEach(async () => { resetApp(); await AsyncStorage.clear(); setClock('2026-12-28 14:00'); alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
afterEach(restoreApp);

describe('후보 모으기', () => {
  it('비어 있으면 예시 칩을 눌러 적을 수 있다', async () => {
    await open();
    expect(screen.getByText('가고 싶은 곳을 적어 주세요')).toBeTruthy();
    await tap('example-방탈출');
    await tap('candidate-send', 2);
    await waitFor(() => expect(storedUnder('dateCandidates/')).toHaveLength(1));
    expect(storedUnder('dateCandidates/')[0]![1]).toMatchObject({ title: '방탈출', createdBy: 'u1' });
    expect(screen.getByTestId('candidate-input').props.value).toBe('');
  });

  it('후보가 하나면 시작할 수 없고 까닭을 알려 준다', async () => {
    candidate('escape', '방탈출');
    await open();
    expect(screen.getByText('후보가 둘은 있어야 해요')).toBeTruthy();
    await tap('btn-start-round');
    expect(storedUnder('voteSessions/')).toEqual([]);
    expect(screen.getByLabelText('방탈출, 지우 후보')).toBeTruthy();
  });

  it('같은 곳을 두 번 적지 않게 한다', async () => {
    candidate('escape', '방탈출');
    await open();
    await fireEvent.changeText(screen.getByTestId('candidate-input'), '방탈출');
    expect(screen.getByText('이미 적어 둔 곳이에요')).toBeTruthy();
    await tap('candidate-send');
    expect(storedUnder('dateCandidates/')).toHaveLength(1);
  });

  it('저장하지 못하면 적은 글이 남고, 다시 눌러도 하나만 생긴다', async () => {
    await open();
    await fireEvent.changeText(screen.getByTestId('candidate-input'), '전시회');
    failNextWrite();
    await tap('candidate-send');
    expect(await screen.findByTestId('candidate-failed')).toBeTruthy();
    expect(screen.getByTestId('candidate-input').props.value).toBe('전시회');
    await tap('candidate-send');
    await waitFor(() => expect(storedUnder('dateCandidates/')).toHaveLength(1));
  });

  it('[regression] 방금 적은 곳을 저장하는 동안 "이미 적어 둔 곳"이라고 하지 않는다', async () => {
    await open();
    await fireEvent.changeText(screen.getByTestId('candidate-input'), '전시회');
    holdWrites();
    await tap('candidate-send');
    expect(storedUnder('dateCandidates/')).toHaveLength(1);
    expect(screen.queryByText('이미 적어 둔 곳이에요')).toBeNull();
    await answerWrites(true);
    expect(screen.getByTestId('candidate-input').props.value).toBe('');
  });

  describe('[regression] [BR-1] 저장하지 못했다고 한 곳이 뒤늦게 닿으면 저장한 것이 되고, 다음에 적는 곳이 그것을 덮지 않는다', () => {
    const titles = () => storedUnder('dateCandidates/').map(([, d]) => d.title);
    const cut = async () => {
      two();
      await open();
      await fireEvent.changeText(screen.getByTestId('candidate-input'), '전시회');
      holdWrites();
      await tap('candidate-send');
      await setOnline(false);
      expect(screen.getByTestId('candidate-failed')).toBeTruthy();
    };
    const land = async () => { await setOnline(true); await answerWrites(true); holdWrites(false); };
    const addNext = async () => {
      expect(screen.queryByTestId('candidate-failed')).toBeNull();
      await fireEvent.changeText(screen.getByTestId('candidate-input'), '빵집 투어');
      await tap('candidate-send');
      expect(titles()).toEqual(['방탈출', '영화관', '전시회', '빵집 투어']);
    };

    it('목록을 보고 있을 때', async () => {
      await cut(); await land();
      expect(screen.getByTestId('candidate-input').props.value).toBe('');
      await addNext();
    });

    it('상대가 고르기를 시작해 목록이 없을 때', async () => {
      await cut();
      await act(async () => { round('v1', {}); });
      await land();
      await act(async () => { round('v1', { status: 'cancelled' }); });
      expect(screen.getByTestId('candidate-input').props.value).toBe('');
      await addNext();
    });

    it('그사이 고쳐 적었으면 그 글은 다음 후보가 된다', async () => {
      await cut();
      await fireEvent.changeText(screen.getByTestId('candidate-input'), '빵집');
      await land();
      expect(screen.getByTestId('candidate-input').props.value).toBe('빵집');
      await addNext();
    });

    it('닿기 전에 고쳐 다시 보내면 틀린 글은 남지 않는다', async () => {
      await cut();
      await fireEvent.changeText(screen.getByTestId('candidate-input'), '사진전');
      await setOnline(true);
      await tap('candidate-send');
      await answerWrites(true);
      expect(titles()).toEqual(['방탈출', '영화관', '사진전']);
      expect(screen.getByTestId('candidate-input').props.value).toBe('');
    });
  });

  it('[regression] 적던 글은 상대가 고르기를 시작했다 그만둬도 남는다', async () => {
    two();
    await open();
    await fireEvent.changeText(screen.getByTestId('candidate-input'), '한강에서 자전');
    await act(async () => { round('v1', {}); });
    expect(screen.queryByTestId('candidate-input')).toBeNull();
    await act(async () => { round('v1', { status: 'cancelled' }); });
    expect(screen.getByTestId('candidate-input').props.value).toBe('한강에서 자전');
  });

  it('[regression] [BR-8] 지우는 답을 기다리는 동안 다른 것도 지울 수 있고, 거절되면 돌아오고 알린다', async () => {
    two();
    await open();
    holdWrites();
    await tap('candidate-delete-escape');
    await tap('candidate-delete-movie');
    expect(storedUnder('dateCandidates/')).toEqual([]);
    await answerWrites(false);
    expect(screen.getByTestId('candidate-escape')).toBeTruthy();
    expect(screen.getByText('지우지 못했어요. 다시 눌러 주세요')).toBeTruthy();
  });

  it('[BR-8] 하나씩 지운다. 화면 읽기의 동작 메뉴로도 지울 수 있다', async () => {
    two();
    await open();
    await tap('candidate-delete-escape');
    await waitFor(() => expect(screen.queryByTestId('candidate-escape')).toBeNull());
    await fireEvent(screen.getByTestId('candidate-movie'), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    await waitFor(() => expect(storedUnder('dateCandidates/')).toEqual([]));
  });

  it('읽지 못하면 비었다고 하지 않는다', async () => {
    const recover = failReads('dateCandidates');
    await open();
    expect(screen.queryByText('가고 싶은 곳을 적어 주세요')).toBeNull();
    recover(); two();
    await tap('load-failed-retry');
    expect(screen.getByTestId('candidate-escape')).toBeTruthy();
  });
});

describe('고르는 중', () => {
  it('[BR-10] 시작하면 바로 고르는 화면이 되고, 줄을 누른 뒤 버튼으로 확정한다', async () => {
    two();
    await open();
    await tap('btn-start-round', 2);
    expect(await screen.findByLabelText('나, 내 차례')).toBeTruthy();
    expect(storedUnder('voteSessions/')).toHaveLength(1);
    expect(screen.queryByTestId('candidate-delete-escape')).toBeNull(); // 고르는 동안에는 지울 수 없다
    expect(button('btn-vote').accessibilityState.disabled).toBe(true);
    await tap('option-escape');
    expect(storedUnder('voteSessions/')[0]![1].choices).toEqual({}); // 누르기만 해서는 저장되지 않는다
    expect(button('btn-vote').accessibilityLabel).toBe('방탈출로 고르기');
    await tap('btn-vote');
    expect(await screen.findByText('지우를 기다리는 중')).toBeTruthy();
    expect(screen.getByLabelText('나, 골랐어요')).toBeTruthy();
    expect(storedUnder('voteSessions/')[0]![1]).toMatchObject({ status: 'in_progress', choices: { u1: 'escape' } });
  });

  it('[BR-4] 상대가 골랐다는 것만 보이고 무엇인지는 보이지 않는다', async () => {
    two(); round('v1', { choices: { u2: 'movie' }, titles: { movie: '영화관' } });
    await open();
    expect(screen.getByLabelText('지우, 골랐어요')).toBeTruthy();
    expect(screen.getByLabelText('나, 내 차례')).toBeTruthy();
    for (const id of ['escape', 'movie']) expect(screen.getByTestId(`option-${id}`).props.accessibilityState.checked).toBe(false);
  });

  it('[BR-9] 기다리는 동안 다른 곳으로 바꿀 수 있다', async () => {
    two(); round('v1', { choices: { u1: 'escape' } });
    await open();
    await tap('option-movie');
    expect(button('btn-vote').accessibilityLabel).toBe('영화관으로 바꾸기');
    await tap('btn-vote');
    await waitFor(() => expect(stored('voteSessions/v1')!.choices).toEqual({ u1: 'movie' }));
    expect(screen.getByTestId('vote-waiting')).toBeTruthy();
  });

  it('[BR-12] 후보를 좁힌 라운드에서는 그 둘만 고를 수 있다', async () => {
    two(); candidate('walk', '한강 산책', 'u1', 3); round('v1', { pool: ['escape', 'movie'] });
    await open();
    expect(screen.getAllByTestId(/^option-/).map(n => n.props.testID)).toEqual(['option-escape', 'option-movie']);
  });

  it('[BR-11] 그만두면 묻고, 후보 목록으로 돌아간다', async () => {
    two(); round('v1', {});
    await open();
    await tap('btn-stop-round');
    await answerAlert(alert, '그만두기');
    expect(await screen.findByTestId('candidate-list')).toBeTruthy();
    expect(stored('voteSessions/v1')!.status).toBe('cancelled');
    expect(storedUnder('dateCandidates/')).toHaveLength(2);
  });

  it('인터넷이 없으면 고르지 못했다고 바로 알린다', async () => {
    two(); round('v1', {});
    await open();
    await tap('option-escape');
    await setOnline(false);
    await tap('btn-vote');
    expect(await screen.findByTestId('save-failed')).toBeTruthy();
  });
});

describe('결과', () => {
  it('[BR-5] 내가 마지막으로 고르면 그 자리에서 결과가 나오고, 같으면 일정으로 이어진다(BR-7)', async () => {
    two(); round('v1', { choices: { u2: 'escape' }, titles: { escape: '방탈출' } });
    await open();
    await tap('option-escape'); await tap('btn-vote');
    expect(await screen.findByText('둘 다 좋아')).toBeTruthy();
    expect(screen.getByText('방탈출')).toBeTruthy();
    await tap('btn-make-event');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/event/new', params: { title: '방탈출', type: 'date' } });
  });

  it('[BR-12] 다르면 두 선택을 나란히 보여 주고, 하나를 뽑으면 그곳이 정해진다', async () => {
    two(); revealed('v1', 'movie', 'escape');
    await open();
    expect(screen.getByText('서로 다르게 골랐어요')).toBeTruthy();
    expect(screen.getByLabelText('지우, 방탈출')).toBeTruthy();
    expect(screen.getByLabelText('나, 영화관')).toBeTruthy();
    expect(screen.queryByTestId('btn-make-event')).toBeNull();
    jest.spyOn(Math, 'random').mockReturnValue(0);
    await tap('btn-draw');
    expect(await screen.findByLabelText('나, 영화관, 이번엔 여기')).toBeTruthy();
    expect(stored('voteSessions/v1')!.drawnId).toBe('movie');
    await tap('btn-make-event');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/event/new', params: { title: '영화관', type: 'date' } });
  });

  it('[BR-12] 이 둘로 다시를 누르면 두 후보만으로 새로 고른다', async () => {
    two(); candidate('walk', '한강 산책', 'u1', 3); revealed('v1', 'movie', 'escape');
    await open();
    await tap('btn-again');
    expect(await screen.findByLabelText('나, 내 차례')).toBeTruthy();
    expect(screen.getAllByTestId(/^option-/)).toHaveLength(2);
    expect(storedUnder('voteSessions/').find(([, r]) => r.status === 'in_progress')![1].pool).toEqual(['escape', 'movie']);
  });

  it('[regression] [BR-12] 내가 다시 시작하는 동안 상대가 시작했다고 하지 않는다', async () => {
    two(); revealed('v1', 'movie', 'escape');
    await open();
    holdWrites();
    await tap('btn-again');
    expect(screen.queryByText('지우가 고르기를 새로 시작했어요')).toBeNull();
    expect(screen.getByText('서로 다르게 골랐어요')).toBeTruthy();
    await answerWrites(true);
    expect(await screen.findByLabelText('나, 내 차례')).toBeTruthy();
  });

  it('[BR-13] 못 본 결과는 들어올 때 한 번 먼저 나오고, 그다음부터는 목록 위 한 줄로 남는다', async () => {
    two(); revealed('v1', 'escape', 'escape');
    await open();
    expect(screen.getByText('둘 다 좋아')).toBeTruthy();
    await act(async () => { screen.unmount(); });
    await open();
    expect(await screen.findByTestId('candidate-list')).toBeTruthy();
    await tap('last-result');
    expect(screen.getByText('둘 다 좋아')).toBeTruthy();
    await tap('btn-to-list');
    expect(screen.getByTestId('candidate-list')).toBeTruthy();
  });

  it('[BR-13] 오래된 결과는 새로 알리지 않는다', async () => {
    two(); revealed('v1', 'escape', 'escape', { startedAt: new Date('2026-12-01T00:00:00Z'), revealedAt: new Date('2026-12-01T00:10:00Z') });
    await open();
    expect(screen.getByTestId('candidate-list')).toBeTruthy();
  });

  it('[BR-13] 결과를 보는 동안 상대가 새로 시작해도 결과가 사라지지 않는다', async () => {
    two(); revealed('v1', 'movie', 'escape');
    await open();
    await act(async () => { round('v2', { startedAt: new Date('2026-12-28T05:00:00Z') }); });
    expect(screen.getByText('서로 다르게 골랐어요')).toBeTruthy();
    expect(screen.getByText('지우가 고르기를 새로 시작했어요')).toBeTruthy();
    expect(screen.queryByTestId('btn-draw')).toBeNull();
    await tap('btn-next-round');
    expect(screen.getByLabelText('나, 내 차례')).toBeTruthy();
  });

  it('지난 결과 목록을 연다', async () => {
    two(); revealed('v1', 'escape', 'escape', { startedAt: new Date('2026-12-01T00:00:00Z'), revealedAt: new Date('2026-12-01T00:10:00Z') });
    await open();
    await tap('btn-past-results');
    expect(await screen.findByTestId('past-v1')).toHaveTextContent(/방탈출.*둘 다 좋아.*12월 1일 화요일/);
  });
});
