import '../../test-utils/mocks';

import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Alert, StyleSheet } from 'react-native';

import { choosePhoto } from '../../core/photos/pick';
import BingoHistoryScreen from '../../features/couple-bingo/BingoHistoryScreen';
import BingoScreen from '../../features/couple-bingo/BingoScreen';
import BoardMakerScreen from '../../features/couple-bingo/BoardMakerScreen';
import { DEFAULT_BINGO_ITEMS } from '../../features/couple-bingo/defaultItems';
import { answerAlert, answerWrites, cover, failNextWrite, failPages, failReads, holdWrites, refocus, renderApp, resetApp, restoreApp, router, seed, setClock, setOnline, setParams, stored, storedUnder, tap, tapOutside, tryToLeave } from '../../test-utils/app';

jest.mock('../../core/photos/pick', () => ({ ...jest.requireActual('../../core/photos/pick'), choosePhoto: jest.fn() }));
jest.mock('expo-image-picker', () => ({}));

const THUMB = 'data:image/jpeg;base64,VEg=';
const cells = (...list: number[]) => Object.fromEntries(list.map(i => [i, true]));
const by = (uid: string, ...list: number[]) => Object.fromEntries(list.map(i => [i, { uid, at: new Date('2026-12-20T03:00:00Z') }]));
const board = (id: string, patch: Record<string, unknown> = {}) => seed(`bingoBoards/${id}`, {
  coupleId: 'c1', boardType: 'couple', ownerUid: null, status: 'active', items: DEFAULT_BINGO_ITEMS, checkedItems: {}, checkedBy: {}, photos: {}, completedLines: [], startedAt: new Date('2026-11-01T03:00:00Z'), ...patch,
});
const saved = (id = 'b') => stored(`bingoBoards/${id}`) as { items: string[]; checkedItems: object; photos: Record<string, { ref: string }>; status: string };
const closed = (id: string) => waitFor(() => expect(screen.queryByTestId(id)).toBeNull());
const count = () => screen.getByTestId('bingo-count');

let alert: jest.SpyInstance;
beforeEach(() => { resetApp(); setClock('2026-12-28 14:00'); alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
afterEach(restoreApp);

describe('판이 없을 때', () => {
  it('기본 판을 보여 주고, 이대로 시작을 두 번 눌러도 판은 하나다', async () => {
    await renderApp(<BingoScreen />);
    expect(screen.getByLabelText('한강 피크닉')).toBeTruthy();
    await tap('btn-start-default', 2);
    expect(count()).toHaveTextContent('0 / 25');
    expect(storedUnder('bingoBoards/')).toHaveLength(1);
  });

  it('고쳐서 시작은 판 만들기를 연다', async () => {
    await renderApp(<BingoScreen />);
    await tap('btn-edit-start');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/(features)/bingo-new', params: {} });
  });

  it('읽지 못하면 판이 없다고 하지 않는다', async () => {
    failReads('bingoBoards');
    await renderApp(<BingoScreen />);
    expect(screen.getByTestId('load-failed')).toBeTruthy();
    expect(screen.queryByTestId('btn-start-default')).toBeNull();
  });
});

describe('칸', () => {
  const open = async (patch?: Record<string, unknown>) => { board('b', patch); await renderApp(<BingoScreen />); };

  it('[BR-4/10] 안 한 칸을 누르면 가까운 줄을 알려 주고, 했다고 표시한다', async () => {
    await open({ checkedItems: cells(5, 6), checkedBy: by('u2', 5, 6) });
    await tap('cell-7');
    expect(screen.getByTestId('nearest-line')).toHaveTextContent('하면 둘째 줄이 2칸 남아요');
    await tap('btn-done', 2);
    expect(count()).toHaveTextContent('3 / 25');
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(saved().checkedItems).toEqual(cells(5, 6, 7)));
    expect(stored('bingoBoards/b')).toMatchObject({ checkedBy: { 7: { uid: 'u1' } } });
    await closed('sheet-cell');
  });

  it('[BR-5/7] 줄을 완성하면 그 줄을 진하게 칠하고 햅틱을 낸다', async () => {
    await open({ checkedItems: cells(0, 1, 2, 3), checkedBy: by('u2', 0, 1, 2, 3) });
    expect(screen.queryByTestId('strong-0')).toBeNull();
    await tap('cell-4'); await tap('btn-done');
    expect(count()).toHaveTextContent('5 / 25 · 1줄 완성');
    expect([0, 1, 2, 3, 4].every(i => screen.queryByTestId(`strong-${i}`))).toBe(true);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    await waitFor(() => expect(stored('bingoBoards/b')).toMatchObject({ completedLines: [0] }));
  });

  it('저장하지 못하면 칸을 되돌리고 알린다', async () => {
    await open();
    failNextWrite('update');
    await tap('cell-7'); await tap('btn-done');
    expect(await screen.findByText('저장하지 못했어요')).toBeTruthy();
    expect(count()).toHaveTextContent('0 / 25');
    expect(screen.queryByTestId('done-7')).toBeNull();
  });

  it('연달아 누른 칸을 모두 저장한다', async () => {
    await open();
    for (const i of [1, 2, 3]) { await tap(`cell-${i}`); await tap('btn-done'); await closed('sheet-cell'); }
    await waitFor(() => expect(saved().checkedItems).toEqual(cells(1, 2, 3)));
  });

  it('[BR-11] 사진과 함께 하면 칸이 사진으로 바뀌고, 되돌리면 물어본 뒤 사진도 지운다', async () => {
    jest.mocked(choosePhoto).mockResolvedValue({ uri: THUMB, width: 4, height: 3 });
    await open();
    await tap('cell-7'); await tap('btn-with-photo');
    expect(screen.getByTestId('cell-photo-7')).toBeTruthy();
    await waitFor(() => expect(saved().photos[7]).toBeTruthy());
    expect(storedUnder('couples/c1/album/')[0]![1]).toMatchObject({ source: 'bingo', sourceId: 'b', by: 'u1' });
    await closed('sheet-cell');
    await tap('cell-7');
    expect(screen.getByTestId('record-photo')).toBeTruthy();
    expect(screen.getByText('민서 · 12월 28일')).toBeTruthy();
    await tap('btn-undo');
    expect(alert).toHaveBeenLastCalledWith('되돌릴까요?', '붙인 사진도 함께 지워져요', expect.anything());
    await answerAlert(alert, '되돌리기');
    await waitFor(() => expect(saved().checkedItems).toEqual({}));
    expect([...storedUnder('couples/c1/photoData/'), ...storedUnder('couples/c1/album/')]).toEqual([]);
  });

  it('[BR-4] 한 칸에는 누가 언제 했는지 나오고, 사진이 없으면 바로 되돌린다', async () => {
    await open({ checkedItems: cells(3), checkedBy: by('u2', 3) });
    await tap('cell-3');
    expect(screen.getByText('지우 · 12월 20일')).toBeTruthy();
    expect(screen.queryByTestId('btn-rename')).toBeNull();
    await tap('btn-undo');
    expect(alert).not.toHaveBeenCalled();
    await waitFor(() => expect(saved().checkedItems).toEqual({}));
  });

  it('[BR-8/12] 안 한 칸은 고칠 수 있다. 고치는 사이 상대가 했으면 한 칸으로 바뀐다', async () => {
    await open();
    await tap('cell-3'); await tap('btn-rename');
    expect(screen.getByTestId('btn-save-item').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.changeText(screen.getByTestId('input-item'), '별 보기');
    await tap('btn-save-item', 2);
    await closed('sheet-cell');
    expect(screen.getByLabelText('별 보기')).toBeTruthy();
    await tap('cell-4'); await tap('btn-rename');
    await act(async () => { board('b', { checkedItems: cells(4), checkedBy: by('u2', 4) }); });
    expect(screen.queryByTestId('input-item')).toBeNull();
    expect(screen.getByTestId('btn-undo')).toBeTruthy();
  });

  it('[regression] 자판이 떠 있어도 항목 저장을 한 번에 누를 수 있다', async () => {
    await open();
    await tap('cell-3'); await tap('btn-rename');
    await fireEvent.changeText(screen.getByTestId('input-item'), '별 보기');
    await tap('btn-save-item');
    await waitFor(() => expect(saved().items[3]).toBe('별 보기'));
  });

  it('[BR-6] 다 채워도 판은 남고, 새 판 만들기가 나온다', async () => {
    const all = [...Array(25).keys()];
    await open({ checkedItems: cells(...all), checkedBy: by('u2', ...all) });
    expect(count()).toHaveTextContent('25 / 25 · 12줄 완성');
    expect(screen.getByText('25칸을 다 채웠어요')).toBeTruthy();
    await tap('btn-new-board');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/(features)/bingo-new', params: { previous: 'b' } });
  });
});

describe('판 만들기', () => {
  const open = async (previous?: string) => { setParams(previous ? { previous } : {}); await renderApp(<BoardMakerScreen />); };
  const input = () => screen.getByTestId('input-cell');
  const start = () => screen.getByTestId('btn-start').props.accessibilityState;

  it('[BR-3] 비우면 첫 칸부터 이어서 적고, 빈칸이 있으면 시작할 수 없다', async () => {
    await open();
    await tap('btn-clear'); await answerAlert(alert, '비우기');
    expect(screen.getByTestId('maker-note')).toHaveTextContent('빈칸이 25개 남았어요');
    expect(start()).toMatchObject({ disabled: true });
    await fireEvent.changeText(input(), '한강');
    await fireEvent(input(), 'submitEditing');
    expect(input().props).toMatchObject({ value: '', accessibilityLabel: '2번째 칸' });
    await fireEvent.changeText(input(), '산책');
    expect(screen.getByLabelText('한강')).toBeTruthy();
    expect(screen.getByLabelText('산책')).toBeTruthy();
    expect(screen.getByTestId('maker-note')).toHaveTextContent('빈칸이 23개 남았어요');
  });

  it('[regression] 빈칸에 적으면 점선의 두께를 0 으로 적는다. 빼기만 하면 Android 에서 적은 글이 보이지 않는다', async () => {
    await open();
    await tap('btn-clear'); await answerAlert(alert, '비우기');
    const border = () => StyleSheet.flatten(screen.getByTestId('cell-0').props.style).borderWidth;
    expect(border()).toBe(1);
    await fireEvent.changeText(input(), '한강');
    expect(border()).toBe(0);
  });

  it('섞어도 항목은 그대로고, 고친 칸으로 시작하면 지금 판은 지난 판이 된다', async () => {
    board('b', { checkedItems: cells(0) });
    await open('b');
    expect(screen.getByText('시작하면 지금 판은 지난 판으로 넘어가요')).toBeTruthy();
    await tap('btn-shuffle');
    await tap('cell-3');
    await fireEvent.changeText(input(), '별 보기'); await tap('btn-cell-done');
    expect(screen.queryByTestId('input-cell')).toBeNull();
    await tap('btn-start', 2);
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(saved().status).toBe('completed');
    const [, made] = storedUnder('bingoBoards/').find(([path]) => path !== 'bingoBoards/b')!;
    expect(made).toMatchObject({ status: 'active', boardType: 'couple' });
    const items = made.items as string[];
    expect(items[3]).toBe('별 보기');
    expect(items.filter(item => DEFAULT_BINGO_ITEMS.includes(item))).toHaveLength(24);
    expect(new Set(items).size).toBe(25);
  });

  it('[regression] [BR-9] 시작하지 못했다고 한 판이 뒤늦게 닿으면 시작한 것이 된다. 다시 누르게 두면 그사이 상대가 채운 칸이 지워진다', async () => {
    await open();
    await tap('cell-0'); await fireEvent.changeText(input(), '별 보기'); await tap('btn-cell-done');
    holdWrites();
    await tap('btn-start');
    await setOnline(false);
    expect(screen.getByTestId('save-failed')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    await setOnline(true);
    await answerWrites(true);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(await tryToLeave()).toBe(true); // 만들던 판을 버릴지 묻지 않는다
    expect(storedUnder('bingoBoards/')).toEqual([[expect.any(String), expect.objectContaining({ status: 'active', items: expect.arrayContaining(['별 보기']) })]]);
  });

  it('[regression] 시작하는 사이 알림을 눌러 다른 화면이 위에 열렸으면, 그 화면을 닫지 않고 돌아왔을 때 이 화면을 닫는다', async () => {
    await open();
    holdWrites();
    await tap('btn-start');
    cover();
    await answerWrites(true);
    expect(router.back).not.toHaveBeenCalled();
    await refocus();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('만드는 사이 상대가 새 판을 시작했으면 먼저 묻는다', async () => {
    board('b');
    await open('b');
    await act(async () => { board('b', { status: 'completed' }); board('지우 판', { startedAt: new Date('2026-12-28T04:00:00Z') }); });
    await tap('btn-start');
    expect(alert).toHaveBeenLastCalledWith('지우가 먼저 새 판을 시작했어요', expect.any(String), expect.anything());
    await answerAlert(alert, '그만두기');
    expect(storedUnder('bingoBoards/')).toHaveLength(2);
    expect(saved('지우 판').status).toBe('active');
  });

  it('바꾼 것이 있으면 떠나기 전에 묻는다', async () => {
    await open();
    expect(await tryToLeave()).toBe(true);
    await tap('cell-0'); await fireEvent.changeText(input(), '별');
    expect(await tryToLeave()).toBe(false);
    expect(alert).toHaveBeenLastCalledWith('만들던 판을 버릴까요?', undefined, expect.anything());
  });

  it('시작하지 못하면 만든 판이 그대로 남는다', async () => {
    await open();
    failNextWrite();
    await tap('btn-start');
    expect(await screen.findByTestId('save-failed')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    expect(screen.getByLabelText('한강 피크닉')).toBeTruthy();
  });
});

describe('지난 판', () => {
  const past = (id: string, day: number, patch: Record<string, unknown> = {}) => board(id, { status: 'completed', startedAt: new Date(2026, 4, 1), completedAt: new Date(2026, 9, day), ...patch });

  it('[BR-9] 작은 판은 스물다섯 칸을 모두 그리고, 누르면 큰 판에서 칸마다 볼 수 있다', async () => {
    past('봄', 3, { checkedItems: cells(0, 1, 2, 3, 4), checkedBy: by('u2', 0, 1, 2, 3, 4), photos: { 1: { ref: 'fsphoto:c1/p', by: 'u2' } } });
    seed('couples/c1/album/p', { date: '2026-06-01', source: 'bingo', sourceId: '봄', ref: 'fsphoto:c1/p', thumb: THUMB, by: 'u2', createdAt: new Date() });
    await renderApp(<BingoHistoryScreen />);
    expect(screen.getAllByTestId('mini-cell')).toHaveLength(25);
    expect(screen.getByText('5월 1일 - 10월 3일')).toBeTruthy();
    await tap('board-봄');
    expect(screen.getByTestId('cell-photo-1')).toBeTruthy();
    await tap('cell-1');
    expect(screen.getByText('지우 · 12월 20일')).toBeTruthy();
    expect(screen.queryByTestId('btn-undo')).toBeNull();
    await tapOutside('sheet-board'); await closed('sheet-board');
  });

  it('[BR-1] 예전에 만든 개인 판과 둘째 판도 여기서 본다', async () => {
    board('지금'); board('둘째', { startedAt: new Date('2026-09-01T03:00:00Z') });
    board('개인', { boardType: 'personal', ownerUid: 'u2', startedAt: new Date('2026-10-01T03:00:00Z'), checkedItems: cells(0) });
    await renderApp(<BingoHistoryScreen />);
    expect(screen.queryByTestId('board-지금')).toBeNull();
    expect(screen.getByLabelText('10월 1일부터, 지우의 개인 판 · 1 / 25')).toBeTruthy();
    expect(screen.getByTestId('board-둘째')).toBeTruthy();
  });

  it('없으면 없다고, 읽지 못하면 다시 읽게 한다', async () => {
    const recover = failPages();
    await renderApp(<BingoHistoryScreen />);
    expect(screen.queryByText('아직 끝낸 판이 없어요')).toBeNull();
    recover();
    await tap('load-failed-retry');
    expect(await screen.findByText('아직 끝낸 판이 없어요')).toBeTruthy();
  });
});
