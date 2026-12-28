import { resetMockDb } from '../../../__mocks__/firebase';

// ADR-032: 채팅 이미지는 core/photos 로 인코딩해 Firestore photoData 에 저장하고 참조를 imageUrl 에 둔다.
const mockEncodeJpeg    = jest.fn();
const mockMakePhotoWrite = jest.fn();
const mockUploadBytes   = jest.fn();

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('firebase/storage', () => ({
  ref:            jest.fn(),
  uploadBytes:    (...args: unknown[]) => mockUploadBytes(...args),
  getDownloadURL: jest.fn(),
}));
jest.mock('../../../core/config/firebase', () => ({ db: {} }));
jest.mock('../../../core/photos', () => ({
  toDataUrl:     (base64: string) => `data:image/jpeg;base64,${base64}`,
  encodeJpeg:    (...args: unknown[]) => mockEncodeJpeg(...args),
  makePhotoWrite: (...args: unknown[]) => mockMakePhotoWrite(...args),
}));

import { sendImageMessage } from '../index';

const ENCODED = { base64: 'QUJD', width: 1080, height: 810 };

beforeEach(() => {
  resetMockDb();
  jest.clearAllMocks();
  mockEncodeJpeg.mockResolvedValue(ENCODED);
  mockMakePhotoWrite.mockReturnValue({ ref: { path: 'couples/couple1/photoData/img1', id: 'img1' }, url: 'fsphoto:couple1/img1', data: { data: ENCODED.base64, createdBy: 'u1' } });
});

describe('sendImageMessage', () => {
  it('[BR-6] 원본은 긴 변 1080px·품질 0.7, 대화에 그릴 작은 사진은 480px 로 만든다', async () => {
    await sendImageMessage('couple1', 'u1', { uri: 'file://original.jpg', width: 4032, height: 3024 });
    expect(mockEncodeJpeg.mock.calls).toEqual([
      ['file://original.jpg', { maxSide: 1080, quality: 0.7, width: 4032, height: 3024 }],
      ['file://original.jpg', { maxSide: 480, quality: 0.5, maxChars: 80_000, width: 4032, height: 3024 }],
    ]);
  });

  it('[ADR-032] 인코딩한 이미지를 보낸 사람 uid 로 커플 photoData 에 저장', async () => {
    await sendImageMessage('couple1', 'u1', { uri: 'file://img.jpg' });
    expect(mockMakePhotoWrite).toHaveBeenCalledWith('couple1', 'u1', ENCODED);
  });

  it('[회귀] firebase uploadBytes 를 쓰지 않는다 — RN 에서 ArrayBuffer Blob 생성 오류로 실패', async () => {
    await sendImageMessage('couple1', 'u1', { uri: 'file://img.jpg' });
    expect(mockUploadBytes).not.toHaveBeenCalled();
  });

  it('[BR-6] Firestore 메시지 문서에 imageUrl(참조)과 작은 사진, senderId 저장', async () => {
    await sendImageMessage('couple1', 'u1', { uri: 'file://img.jpg' });
    const db = require('../../../__mocks__/firebase').getMockDb() as Map<string, Record<string, unknown>>;
    const msgDoc = [...db.values()].find(d => d['imageUrl'] !== undefined);
    expect(msgDoc?.['imageUrl']).toBe('fsphoto:couple1/img1');
    expect(msgDoc).toMatchObject({ senderId: 'u1', text: '', thumb: 'data:image/jpeg;base64,QUJD' });
  });
});
