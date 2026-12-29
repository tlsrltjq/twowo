/**
 * ADR-049: 한 번 받은 사진은 앱을 다시 켜도 서버에서 다시 읽지 않는다.
 * 파일은 jest-expo 의 메모리 파일 시스템에 쓴다. 한도와 본 날은 files.test.ts 가 본다.
 */
import { getDoc } from 'firebase/firestore';

import { resetMockDb, seedMockDb } from '../../../__mocks__/firebase';
import { closePhotoFiles, readPhotoFile, settlePhotoFiles } from '../files';
import { clearPhotoCache, forgetPhoto, forgetThumb, loadThumb, readyPhotoUri, resolvePhotoUri, thumbCache, toDataUrl } from '../index';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('../../config/firebase', () => ({ db: {} }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' } }));

const ours = { uid: 'a', coupleId: 'pair' };
const PHOTO = 'fsphoto:pair/p';
const reads = getDoc as jest.Mock;
/** 앱을 껐다 켠다: 메모리는 비고 휴대폰의 파일만 남는다 */
const restart = () => { clearPhotoCache(); closePhotoFiles(); settlePhotoFiles(ours); reads.mockClear(); };
/** 서버의 답을 붙잡아 둔다. 돌려받은 함수로 답을 보낸다. */
const hold = (data: object) => {
  let answer!: () => void;
  reads.mockImplementationOnce(() => new Promise(done => { answer = () => done({ exists: () => true, data: () => data }); }));
  return () => answer();
};

beforeEach(() => {
  settlePhotoFiles(null);
  resetMockDb(); restart();
  seedMockDb('couples/pair/photoData/p', { data: 'QUJD' });
  seedMockDb('photos/t', { thumbUrl: toDataUrl('VEg=') });
});
afterEach(closePhotoFiles);

describe('큰 사진', () => {
  it('[BR-PV6] 한 번 본 사진은 앱을 다시 켜도 서버에 묻지 않고, 첫 그림부터 보인다', async () => {
    expect(await resolvePhotoUri(PHOTO)).toBe(toDataUrl('QUJD'));
    expect(reads).toHaveBeenCalledTimes(1);
    restart();
    expect(readyPhotoUri(PHOTO)).toBe(toDataUrl('QUJD'));
    expect(await resolvePhotoUri(PHOTO)).toBe(toDataUrl('QUJD'));
    expect(reads).not.toHaveBeenCalled();
  });

  it('[BR-PV6] 지운 사진은 다시 켜도 나오지 않는다', async () => {
    await resolvePhotoUri(PHOTO);
    forgetPhoto(PHOTO);
    expect(readyPhotoUri(PHOTO)).toBeNull();
    restart();
    expect(readyPhotoUri(PHOTO)).toBeNull();
  });

  it('[BR-PV6] 읽는 사이 지운 사진은 늦게 와도 남기지 않는다', async () => {
    const answer = hold({ data: 'QUJD' });
    const reading = resolvePhotoUri(PHOTO);
    forgetPhoto(PHOTO);
    answer();
    await reading;
    expect(readyPhotoUri(PHOTO)).toBeNull();
    restart();
    expect(readyPhotoUri(PHOTO)).toBeNull();
  });

  it('[BR-S2] 읽는 사이 다른 커플이 되면 늦게 온 앞 커플의 사진을 새 폴더에 남기지 않는다', async () => {
    const answer = hold({ data: 'QUJD' });
    const reading = resolvePhotoUri(PHOTO);
    clearPhotoCache(); settlePhotoFiles({ uid: 'a', coupleId: 'new' });
    answer();
    expect(await reading).toBeNull();
    expect(readyPhotoUri(PHOTO)).toBeNull();
  });
});

describe('달력 칸의 작은 사진', () => {
  it('[BR-16] 한 번 본 칸의 사진은 앱을 다시 켜도 서버에 묻지 않는다', async () => {
    await loadThumb('t');
    expect(thumbCache.get('t')).toBe(toDataUrl('VEg='));
    expect(reads).toHaveBeenCalledTimes(1);
    restart();
    await loadThumb('t');
    expect(thumbCache.get('t')).toBe(toDataUrl('VEg='));
    expect(reads).not.toHaveBeenCalled();
  });

  it('[BR-16] 지운 사진과, 읽는 사이 지운 사진은 남지 않는다', async () => {
    await loadThumb('t');
    forgetThumb('t');
    expect(thumbCache.has('t')).toBe(false);
    restart();
    const answer = hold({ thumbUrl: toDataUrl('VEg=') });
    const reading = loadThumb('t');
    expect(reads).toHaveBeenCalledTimes(1);
    forgetThumb('t');
    answer();
    await reading;
    expect(thumbCache.has('t')).toBe(false);
    restart();
    expect(readPhotoFile('thumb-t')).toBeNull();
  });

  it('[BR-S2] 로그아웃한 뒤에 늦게 온 답은 메모리와 휴대폰 어디에도 남지 않는다', async () => {
    const answer = hold({ thumbUrl: toDataUrl('VEg=') });
    const reading = loadThumb('t');
    clearPhotoCache(); settlePhotoFiles(null); settlePhotoFiles({ uid: 'b', coupleId: 'other' });
    answer();
    await reading;
    expect(thumbCache.size).toBe(0);
    expect(readPhotoFile('thumb-t')).toBeNull();
  });

  it('[BR-16] 예전 저장소의 주소로 적힌 작은 사진은 그대로 쓰고 파일로 남기지 않는다', async () => {
    seedMockDb('photos/old', { thumbUrl: 'https://example.com/old.jpg' });
    await loadThumb('old');
    expect(thumbCache.get('old')).toBe('https://example.com/old.jpg');
    restart();
    await loadThumb('old');
    expect(reads).toHaveBeenCalledTimes(1);
  });
});
