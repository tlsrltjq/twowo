import { guardPhotoLimit } from '../upload';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('firebase/storage', () => ({
  getDownloadURL: jest.fn(),
  ref:            jest.fn(),
  uploadBytes:    jest.fn(),
}));
jest.mock('expo-file-system', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));
jest.mock('expo-image-manipulator', () => ({ manipulateAsync: jest.fn(), SaveFormat: { JPEG: 'jpeg' } }));
jest.mock('../../config/firebase', () => ({ db: {}, storage: {} }));

describe('guardPhotoLimit', () => {
  test('[BR-5] 19장은 허용', () => {
    expect(() => guardPhotoLimit(19)).not.toThrow();
  });

  test('[BR-5] 20장(한도)은 거부', () => {
    expect(() => guardPhotoLimit(20)).toThrow('photoIds limit exceeded (max 20)');
  });

  test('[BR-5] 21장도 거부', () => {
    expect(() => guardPhotoLimit(21)).toThrow();
  });
});

// BR-6: 압축/EXIF 제거 결과는 expo-image-manipulator를 실제 실행해야 검증 가능.
// 현재 통합 검사는 인코더를 대체하므로 실제 JPEG 크기·EXIF 검증은 별도 네이티브 실행이 필요하다.
describe('upload BR-6 — 네이티브 검증 미실행', () => {
  test.skip('[BR-6] 실제 1280px / quality 0.7 JPEG·EXIF 검증 — 네이티브 실행 필요', () => {});
});
