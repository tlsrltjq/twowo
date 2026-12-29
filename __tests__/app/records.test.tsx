import '../../test-utils/mocks';

import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import { Alert, Linking, StyleSheet } from 'react-native';

import { useRecordSheet } from '../../components/records/useRecordSheet';
import { choosePhoto } from '../../core/photos/pick';
import ComplimentJarScreen from '../../features/compliment-jar/ComplimentJarScreen';
import FirstMomentsScreen from '../../features/first-moments/FirstMomentsScreen';
import GiftWishlistScreen from '../../features/gift-wishlist/GiftWishlistScreen';
import OurPlaylistScreen from '../../features/our-playlist/OurPlaylistScreen';
import { answerAlert, answerWrites, erase, failNextWrite, failReads, holdReads, holdWrites, pickOn, renderApp, resetApp, restoreApp, seed, setClock, setOnline, settle, stored, storedUnder, tap, tapOutside } from '../../test-utils/app';

jest.mock('../../core/photos/pick', () => ({ ...jest.requireActual('../../core/photos/pick'), choosePhoto: jest.fn() }));
jest.mock('expo-image-picker', () => ({}));

const THUMB = 'data:image/jpeg;base64,VEg=';
const at = (day: string) => new Date(`${day}T03:00:00Z`);
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const order = (prefix: string) => screen.getAllByTestId(new RegExp(`^${prefix}`)).map(row => row.props.testID.replace(prefix, ''));
const closed = (id: string) => waitFor(() => expect(screen.queryByTestId(id)).toBeNull());
const off = (id: string) => screen.getByTestId(id).props.accessibilityState?.disabled;

let alert: jest.SpyInstance;
beforeEach(() => { resetApp(); setClock('2026-12-28 14:00'); alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
afterEach(restoreApp);

// 시트가 내려가는 동안 폼은 아직 살아 있어서, 저장이 끝났다는 말을 닫힌 뒤에 전한다.
it('폼이 닫힌 뒤 늦게 알려 온 상태로 다음에 연 시트를 막지 않는다', async () => {
  const { result } = await renderHook(() => useRecordSheet(['a']));
  await act(() => { result.current.view('a'); result.current.edit(); });
  await act(() => result.current.onForm({ dirty: true, busy: true }));
  expect(result.current.sheet.locked).toBe(true);
  await act(() => { result.current.close(); result.current.onForm({ dirty: true, busy: true }); });
  await act(() => result.current.view('a'));
  expect(result.current.sheet.locked).toBe(false);
  await act(() => result.current.sheet.onClose());
  expect(alert).not.toHaveBeenCalled();
  expect(result.current.mode).toBeNull();
});

describe('처음 한 것들', () => {
  const moment = (id: string, date: string, patch: Record<string, unknown> = {}) => seed(`firstMoments/${id}`, { coupleId: 'c1', addedBy: 'u2', title: id, date, memo: null, photoUrl: null, thumb: null, createdAt: at(date), ...patch });
  const open = () => renderApp(<FirstMomentsScreen />);

  it('[BR-FM6/10] 새것이 위에 오고, 사귄 지 며칠째인지 적고, 해가 바뀌는 곳에 연도를 둔다', async () => {
    moment('첫 연락', '2025-12-20'); moment('첫 여행', '2026-03-15', { photoUrl: 'fsphoto:c1/a', thumb: THUMB }); moment('첫 전시', '2026-12-20', { photoUrl: 'fsphoto:c1/b', thumb: THUMB });
    await open();
    expect(order('moment-')).toEqual(['첫 전시', '첫 여행', '첫 연락']);
    expect(screen.getByLabelText('첫 전시, 12월 20일 일요일 · 사귄 지 340일째')).toBeTruthy();
    expect(screen.getByLabelText('첫 연락, 12월 20일 토요일 · 만나기 전')).toBeTruthy();
    expect(screen.getByText('2025년')).toBeTruthy();
    expect(screen.queryByText('2026년')).toBeNull();
    expect(screen.queryByTestId('thumb-첫 전시')).toBeNull(); // 가장 최근 사진은 크게
    expect(screen.getByTestId('thumb-첫 여행')).toBeTruthy();
  });

  it('사귄 날을 정하지 않았으면 날짜만 적는다', async () => {
    seed('couples/c1', { memberIds: ['u1', 'u2'], status: 'active', createdAt: at('2026-01-20'), anniversaryDate: null });
    moment('첫 전시', '2026-12-20');
    await open();
    expect(screen.getByText('12월 20일 일요일')).toBeTruthy();
  });

  it('비어 있으면 사귄 날의 첫 점에서 시작하고, 두 번 눌러도 하나만 남는다', async () => {
    await open();
    expect(screen.getByText('1월 15일 목요일')).toBeTruthy();
    await tap('btn-start');
    expect(screen.getByTestId('input-title').props.value).toBe('처음 만난 날');
    await tap('btn-save', 2);
    await closed('sheet-moment');
    expect(storedUnder('firstMoments/').map(([, m]) => m)).toEqual([expect.objectContaining({ title: '처음 만난 날', date: '2026-01-15', addedBy: 'u1' })]);
  });

  it('[regression] 작은 폰에서는 메모 칸을 덜 높게 두어, 자판이 떠도 저장 단추가 보인다', async () => {
    const memoOn = async (height: number) => {
      const phone = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 375, height, scale: 2, fontScale: 1 });
      const view = await open();
      await tap('btn-add');
      const { minHeight } = StyleSheet.flatten(screen.getByTestId('input-memo').props.style);
      await view.unmount(); phone.mockRestore();
      return minHeight as number;
    };
    // iPhone SE(667)에서 저장 단추의 아래 끝은 395, 자판의 위 끝은 407 이다. 27 을 줄이지 않으면 단추가 자판에 잘린다.
    expect(await memoOn(844) - await memoOn(667)).toBeGreaterThanOrEqual(27);
  });

  it('[BR-FM5/7] 상대가 적은 것도 고칠 수 있지만 지우기는 없다', async () => {
    moment('첫 여행', '2026-03-15', { memo: '바다' });
    await open();
    await tap('moment-첫 여행');
    expect(screen.getByText('지우가 적었어요')).toBeTruthy();
    expect(screen.queryByTestId('btn-delete')).toBeNull();
    await tap('btn-edit');
    await type('input-title', '첫 바다 여행');
    await tap('input-date'); await pickOn('picker-day', 2026, 3, 14);
    await tap('btn-save');
    await closed('sheet-moment');
    expect(stored('firstMoments/첫 여행')).toMatchObject({ title: '첫 바다 여행', date: '2026-03-14', memo: '바다', addedBy: 'u2' });
  });

  it('[regression] [BR-FM7] 고치는 사이 상대가 다른 칸을 고치면 둘 다 남고, 지웠으면 다시 만들지 않고 알린다', async () => {
    moment('첫 여행', '2026-03-15', { memo: '바다' });
    await open();
    await tap('moment-첫 여행'); await tap('btn-edit');
    await type('input-title', '첫 바다 여행');
    await act(async () => moment('첫 여행', '2026-03-15', { memo: '비가 왔다' }));
    await tap('btn-save');
    await closed('sheet-moment');
    expect(stored('firstMoments/첫 여행')).toMatchObject({ title: '첫 바다 여행', memo: '비가 왔다' });
    await tap('moment-첫 여행'); await tap('btn-edit');
    await type('input-title', '첫 동해');
    await erase('firstMoments/첫 여행');
    await tap('btn-save');
    expect(await screen.findByText('그 사이 지워진 기록이라 고칠 수 없어요')).toBeTruthy();
    expect(storedUnder('firstMoments/')).toHaveLength(0);
  });

  it('[BR-FM8] 사진을 붙이고, 내 것은 물어본 뒤 사진과 함께 지운다', async () => {
    jest.mocked(choosePhoto).mockResolvedValue({ uri: 'file:///a.jpg', width: 4, height: 3 });
    await open();
    await tap('btn-add');
    expect(off('btn-save')).toBe(true);
    await type('input-title', '첫 요리');
    await tap('photo-slot'); await tap('btn-save');
    await closed('sheet-moment');
    const [path] = storedUnder('firstMoments/')[0]!;
    expect(storedUnder('couples/c1/photoData/')).toHaveLength(1);
    expect(storedUnder('couples/c1/album/')[0]![1]).toMatchObject({ source: 'first', date: '2026-12-28', by: 'u1' });
    await tap(`moment-${path.split('/')[1]}`); await tap('btn-delete');
    expect(alert).toHaveBeenLastCalledWith('이 기록을 지울까요?', '사진도 함께 지워져요', expect.anything());
    await answerAlert(alert, '지우기');
    await closed('sheet-moment');
    expect([...storedUnder('firstMoments/'), ...storedUnder('couples/c1/photoData/'), ...storedUnder('couples/c1/album/')]).toEqual([]);
  });

  it('저장하지 못하면 적은 것이 남고, 다시 눌러도 하나만 생긴다', async () => {
    await open();
    await tap('btn-add'); await type('input-title', '첫 요리');
    failNextWrite();
    await tap('btn-save');
    expect(await screen.findByTestId('save-failed')).toBeTruthy();
    expect(screen.getByTestId('input-title').props.value).toBe('첫 요리');
    await tap('btn-save');
    await closed('sheet-moment');
    expect(storedUnder('firstMoments/')).toHaveLength(1);
  });

  it('쓰던 것이 있으면 닫기 전에 묻고, 없으면 바로 닫는다', async () => {
    await open();
    await tap('btn-add'); await type('input-title', '첫');
    await tapOutside('sheet-moment');
    expect(alert).toHaveBeenLastCalledWith('쓰던 내용을 버릴까요?', undefined, expect.anything());
    await answerAlert(alert, '계속 쓰기');
    expect(screen.getByTestId('input-title').props.value).toBe('첫');
    await tapOutside('sheet-moment'); await answerAlert(alert, '버리기');
    await closed('sheet-moment');
    await tap('btn-add'); await tapOutside('sheet-moment');
    expect(alert).toHaveBeenCalledTimes(2);
    await closed('sheet-moment');
  });

  it('보는 사이 지워지면 닫힌다', async () => {
    moment('첫 여행', '2026-03-15');
    await open();
    await tap('moment-첫 여행');
    await erase('firstMoments/첫 여행');
    await closed('sheet-moment');
  });

  it('읽지 못하면 비었다고 하지 않는다', async () => {
    const recover = failReads('firstMoments');
    await open();
    expect(screen.queryByTestId('first-dot')).toBeNull();
    recover(); moment('첫 여행', '2026-03-15');
    await tap('load-failed-retry');
    expect(screen.getByTestId('moment-첫 여행')).toBeTruthy();
  });
});

describe('플레이리스트', () => {
  const song = (id: string, day: string, patch: Record<string, unknown> = {}) => seed(`playlistSongs/${id}`, { coupleId: 'c1', addedBy: 'u2', title: id, artist: '가수', period: null, memo: null, link: null, createdAt: at(day), ...patch });
  const open = () => renderApp(<OurPlaylistScreen />);

  it('[BR-5] 나중에 넣은 노래가 위에 오고, 맨 위의 노래만 메모를 펼친다', async () => {
    song('옛 노래', '2026-03-01', { memo: '첫 여행에서' }); song('새 노래', '2026-12-01', { memo: '드라이브', period: '여름' });
    await open();
    expect(order('song-')).toEqual(['새 노래', '옛 노래']);
    expect(screen.getByText('2곡')).toBeTruthy();
    expect(screen.getByText('가수 · 여름')).toBeTruthy();
    expect(screen.getByTestId('newest-memo')).toHaveTextContent('드라이브');
    expect(screen.queryByText('첫 여행에서')).toBeNull();
    await tap('song-옛 노래');
    expect(screen.getByText('첫 여행에서')).toBeTruthy();
  });

  it('제목과 아티스트가 있어야 넣을 수 있고, 주소가 아니면 알려 준다', async () => {
    await open();
    expect(screen.getByText('같이 듣던 노래를 하나 적어 볼까요')).toBeTruthy();
    await tap('btn-add'); await type('input-title', '노래');
    expect(off('btn-save')).toBe(true);
    await type('input-artist', '가수'); await type('input-link', '그냥 글');
    await tap('btn-save');
    expect(await screen.findByText('주소를 다시 확인해 주세요')).toBeTruthy();
    expect(storedUnder('playlistSongs/')).toEqual([]);
    await type('input-link', 'youtu.be/abc');
    await tap('btn-save', 2);
    await closed('sheet-song');
    expect(storedUnder('playlistSongs/').map(([, s]) => s)).toEqual([expect.objectContaining({ title: '노래', artist: '가수', link: 'https://youtu.be/abc', addedBy: 'u1' })]);
  });

  it('[BR-8] 링크가 있으면 그것을, 없으면 유튜브에서 찾아 연다', async () => {
    song('링크', '2026-12-02', { link: 'https://youtu.be/abc' }); song('밤 편지', '2026-12-01');
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await open();
    await tap('song-링크');
    expect(screen.getByText('듣기')).toBeTruthy();
    await tap('btn-listen');
    expect(openURL).toHaveBeenLastCalledWith('https://youtu.be/abc');
    await tapOutside('sheet-song'); await closed('sheet-song');
    await tap('song-밤 편지'); await tap('btn-listen');
    expect(openURL).toHaveBeenLastCalledWith(`https://www.youtube.com/results?search_query=${encodeURIComponent('밤 편지 가수')}`);
  });

  it('[regression] [BR-6] 못 했다고 한 고치기가 서버에는 닿았어도, 처음 값으로 되돌려 저장하면 되돌아간다', async () => {
    const { runTransaction } = require('../../__mocks__/firebase') as { runTransaction: jest.Mock };
    const real = runTransaction.getMockImplementation()!;
    song('노래', '2026-12-01');
    await open();
    await tap('song-노래'); await tap('btn-edit');
    await type('input-title', '다른 노래');
    runTransaction.mockImplementationOnce(async (...args: unknown[]) => { await real(...args); throw new Error('답을 받지 못함'); });
    await tap('btn-save');
    expect(await screen.findByTestId('save-failed')).toBeTruthy();
    await type('input-title', '노래');
    await tap('btn-save');
    await closed('sheet-song');
    expect(stored('playlistSongs/노래')!.title).toBe('노래');
  });

  it('[BR-6] 상대가 넣은 노래도 지울 수 있다. 지우지 못하면 그대로 두고 알린다', async () => {
    song('노래', '2026-12-01');
    await open();
    await tap('song-노래'); await tap('btn-delete');
    await setOnline(false); await answerAlert(alert, '지우기');
    expect(await screen.findByText('지우지 못했어요. 다시 눌러 주세요')).toBeTruthy();
    await setOnline(true);
    await tap('btn-delete'); await answerAlert(alert, '지우기');
    await closed('sheet-song');
    expect(storedUnder('playlistSongs/')).toEqual([]);
  });
});

describe('칭찬 저금통', () => {
  const put = (id: string, day: string, patch: Record<string, unknown> = {}) => seed(`compliments/${id}`, { coupleId: 'c1', fromUid: 'u2', toUid: 'u1', text: id, createdAt: at(day), readAt: at(day), ...patch });
  const open = () => renderApp(<ComplimentJarScreen />);

  it('[BR-CJ6] 안 읽은 것을 오래된 것부터 하나씩 열고, 열기 전에는 목록에 보이지 않는다', async () => {
    put('읽음', '2026-12-01'); put('먼저', '2026-12-20', { readAt: null }); put('나중', '2026-12-21', { readAt: null });
    await open();
    expect(screen.getByTestId('top-text')).toHaveTextContent('먼저');
    expect(screen.getByText('지우가 새로 넣었어요')).toBeTruthy();
    expect(stored('compliments/먼저')!.readAt).not.toBeNull();
    expect(stored('compliments/나중')!.readAt).toBeNull();
    expect(order('compliment-(?!input|send)')).toEqual(['compliment-먼저', 'compliment-읽음'].map(id => id));
    expect(screen.queryByTestId('btn-draw')).toBeNull();
    await fireEvent.press(screen.getByText('1개 더 있어요'));
    expect(screen.getByTestId('top-text')).toHaveTextContent('나중');
    expect(stored('compliments/나중')!.readAt).not.toBeNull();
    expect(screen.getByTestId('compliment-나중')).toBeTruthy();
  });

  it('[regression] [BR-CJ6] 보는 사이 새로 와도 보던 것은 그대로 있고, 눌러야 열리고 읽음이 된다', async () => {
    put('예전', '2026-12-20');
    await open();
    expect(screen.getByTestId('top-text')).toHaveTextContent('예전');
    await act(async () => put('방금', '2026-12-28', { readAt: null }));
    expect(screen.getByTestId('top-text')).toHaveTextContent('예전');
    expect(stored('compliments/방금')!.readAt).toBeNull();
    expect(screen.queryByTestId('compliment-방금')).toBeNull();
    await fireEvent.press(screen.getByText('새 칭찬이 1개 있어요'));
    expect(screen.getByTestId('top-text')).toHaveTextContent('방금');
    expect(stored('compliments/방금')!.readAt).not.toBeNull();
    expect(screen.getByTestId('compliment-방금')).toBeTruthy();
  });

  it('[regression] [BR-CJ6] 무엇이 안 읽은 것인지 아직 모를 때도 목록에 글이 먼저 보이지 않고, 없다고도 하지 않는다', async () => {
    put('먼저', '2026-12-20', { readAt: null }); put('나중', '2026-12-21', { readAt: null });
    const answer = holdReads('readAt');
    await open();
    expect(screen.queryByTestId('compliment-먼저')).toBeNull();
    expect(screen.queryByTestId('compliment-나중')).toBeNull();
    expect(screen.queryByText('받은 칭찬이 여기에 쌓여요')).toBeNull();
    await answer();
    expect(screen.getByTestId('top-text')).toHaveTextContent('먼저');
    expect(screen.queryByTestId('compliment-나중')).toBeNull();
  });

  it('[BR-CJ7] 다 읽었으면 최근 것을 보여 주고, 하나 꺼내면 다른 것이 나온다', async () => {
    put('옛것', '2026-12-01'); put('최근', '2026-12-20');
    await open();
    expect(screen.getByTestId('top-text')).toHaveTextContent('최근');
    expect(screen.queryByTestId('top-new')).toBeNull();
    await tap('btn-draw');
    await waitFor(() => expect(screen.getByTestId('top-text')).toHaveTextContent('옛것'));
  });

  it('하나뿐이면 꺼내 보기가 없다', async () => {
    put('하나', '2026-12-20');
    await open();
    expect(screen.getByTestId('top-text')).toHaveTextContent('하나');
    expect(screen.queryByTestId('btn-draw')).toBeNull();
  });

  it('[BR-CJ1/2] 처음에는 꺼낼 수 없다고 알리고, 넣지 못하면 글이 남고, 다시 눌러도 하나만 들어간다', async () => {
    await open();
    expect(screen.getByText('아직 비어 있어요. 먼저 하나 넣어 볼까요')).toBeTruthy();
    expect(screen.getByText('넣으면 꺼낼 수 없어요')).toBeTruthy();
    await type('compliment-input', '오늘 고마웠어');
    failNextWrite();
    await tap('compliment-send');
    expect(await screen.findByText('넣지 못했어요. 다시 눌러 주세요')).toBeTruthy();
    expect(screen.getByTestId('compliment-input').props.value).toBe('오늘 고마웠어');
    await tap('compliment-send', 2);
    await waitFor(() => expect(screen.getByTestId('compliment-input').props.value).toBe(''));
    expect(storedUnder('compliments/').map(([, c]) => c)).toEqual([expect.objectContaining({ text: '오늘 고마웠어', fromUid: 'u1', toUid: 'u2', readAt: null })]);
    expect(screen.queryByTestId('notice')).toBeNull();
  });

  it('[BR-CJ5] 넣은 것에서는 상대가 읽었는지 본다', async () => {
    const mine = { fromUid: 'u1', toUid: 'u2' };
    put('읽은 것', '2026-12-20', mine); put('안 읽은 것', '2026-12-21', { ...mine, readAt: null }); put('받은 것', '2026-12-01');
    await open();
    expect(screen.getByText('받은 1')).toBeTruthy();
    await tap('side-sent');
    expect(screen.getByText('12월 20일 · 읽음')).toBeTruthy();
    expect(screen.getByText('12월 21일')).toBeTruthy();
    expect(screen.queryByTestId('compliment-받은 것')).toBeNull();
  });

  it('읽지 못하면 비었다고 하지 않는다', async () => {
    failReads('compliments');
    await open();
    expect(screen.getByTestId('top-failed')).toBeTruthy();
    expect(screen.queryByText('아직 비어 있어요. 먼저 하나 넣어 볼까요')).toBeNull();
    expect(screen.queryByTestId('skeleton')).toBeNull(); // 위에서 못 읽었다고 했으니 아래에서 기다리는 척하지 않는다
  });
});

describe('선물 위시리스트', () => {
  const wish = (id: string, patch: Record<string, unknown> = {}) => seed(`wishlistItems/${id}`, { coupleId: 'c1', addedBy: 'u2', name: id, memo: null, priceRange: null, link: null, photoUrl: null, thumb: null, received: false, createdAt: at('2026-12-01'), ...patch });
  const open = () => renderApp(<GiftWishlistScreen />);

  it('[BR-GW8] 상대 목록에서 몰래 찜하고 푼다. 내 찜 문서에만 남는다', async () => {
    wish('장갑', { link: 'https://a.kr', priceRange: '3만 원대' }); wish('내 것', { addedBy: 'u1' });
    await open();
    expect(screen.queryByTestId('wish-내 것')).toBeNull();
    expect(screen.getByText('3만 원대 · 링크 있음')).toBeTruthy();
    await tap('hold-장갑');
    expect(await screen.findByText('찜해 둠 · 지우에게는 안 보여요')).toBeTruthy();
    expect(stored('couples/c1/wishHolds/u1')).toMatchObject({ ids: ['장갑'] });
    expect(stored('wishlistItems/장갑')).not.toHaveProperty('held');
    await tap('hold-장갑');
    await waitFor(() => expect(stored('couples/c1/wishHolds/u1')).toMatchObject({ ids: [] }));
  });

  it('상대 목록에는 다가오는 기념일까지 며칠 남았는지 적는다', async () => {
    await open();
    expect(screen.getByTestId('next-day')).toHaveTextContent('1주년까지 18일');
    expect(screen.getByText('지우가 아직 적은 게 없어요')).toBeTruthy();
    await tap('whose-me');
    expect(screen.queryByTestId('next-day')).toBeNull();
    expect(screen.getByText('갖고 싶은 걸 적어 두면 지우가 볼 수 있어요')).toBeTruthy();
  });

  it('[BR-GW4] 받았어요는 내 목록에서만 하고, 받은 것은 아래에 모인다', async () => {
    wish('장갑', { addedBy: 'u1' }); wish('책', { addedBy: 'u1', received: true, receivedAt: at('2025-11-03') }); wish('모자');
    await open();
    await tap('wish-모자');
    expect(screen.queryByTestId('btn-received')).toBeNull();
    expect(screen.queryByTestId('btn-edit')).toBeNull();
    await tapOutside('sheet-wish'); await closed('sheet-wish');
    await tap('whose-me');
    expect(screen.getByText('2025년 11월에 받음')).toBeTruthy();
    await tap('wish-장갑'); await tap('btn-received');
    await closed('sheet-wish');
    expect(screen.getByText('12월에 받음')).toBeTruthy();
    expect(stored('wishlistItems/장갑')).toMatchObject({ received: true });
    await tap('wish-장갑');
    expect(within(screen.getByTestId('btn-received')).getByText('아직 못 받았어요')).toBeTruthy();
  });

  it('저장하지 못하면 원래대로 두고 알린다', async () => {
    wish('장갑', { addedBy: 'u1' });
    await open();
    await tap('whose-me'); await tap('wish-장갑');
    failNextWrite('update');
    await tap('btn-received');
    expect(await screen.findByTestId('save-failed')).toBeTruthy();
    expect(within(screen.getByTestId('btn-received')).getByText('받았어요')).toBeTruthy();
    expect(stored('wishlistItems/장갑')).toMatchObject({ received: false });
  });

  /** 저장하는 중에 끊겨 못 했다고 한 뒤, 놓아 준 그 저장이 뒤늦게 닿는다 */
  const cutThenLand = async (button: string) => {
    holdWrites();
    await tap(button);
    await setOnline(false); await settle();
    expect(screen.getByTestId('save-failed')).toBeTruthy();
    await setOnline(true); await answerWrites(true);
    holdWrites(false);
  };

  it('[regression] [BR-GW8] 찜하는 중에 끊긴 뒤 시킨 대로 다시 누르면, 남은 찜이 풀리지 않는다', async () => {
    wish('모자');
    await open();
    await cutThenLand('hold-모자');
    await tap('hold-모자'); await settle();
    expect(stored('couples/c1/wishHolds/u1')).toEqual({ ids: ['모자'] });
    expect(screen.queryByTestId('save-failed')).toBeNull();
    await tap('hold-모자'); await settle(); // 저장된 뒤에는 풀 수 있다
    expect(stored('couples/c1/wishHolds/u1')).toEqual({ ids: [] });
  });

  it('[regression] [BR-GW4] 받았다고 표시하는 중에 끊긴 뒤 다시 누르면, 표시가 되돌려지지 않는다', async () => {
    wish('장갑', { addedBy: 'u1' });
    await open();
    await tap('whose-me'); await tap('wish-장갑');
    await cutThenLand('btn-received');
    expect(within(screen.getByTestId('btn-received')).getByText('받았어요')).toBeTruthy();
    await tap('btn-received');
    await closed('sheet-wish');
    expect(stored('wishlistItems/장갑')).toMatchObject({ received: true });
  });

  it('상대 목록을 보다가 더하면 내 목록에 들어간다', async () => {
    await open();
    await tap('btn-add'); await type('input-name', '목도리'); await type('input-link', 'shop.kr/1');
    await tap('btn-save', 2);
    await closed('sheet-wish');
    expect(storedUnder('wishlistItems/').map(([, w]) => w)).toEqual([expect.objectContaining({ name: '목도리', link: 'https://shop.kr/1', addedBy: 'u1', received: false })]);
    expect(screen.getByText('목도리')).toBeTruthy();
    expect(screen.getByTestId('whose-me').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('찜을 저장하지 못하면 원래대로 두고 알린다', async () => {
    wish('장갑');
    await open();
    failNextWrite();
    await tap('hold-장갑');
    expect(await screen.findByTestId('save-failed')).toBeTruthy();
    expect(screen.queryByText('찜해 둠 · 지우에게는 안 보여요')).toBeNull();
  });
});
