import { saveProfile } from './profile';

jest.mock('firebase/firestore', () => require('../../__mocks__/firebase'));
jest.mock('../config/firebase', () => ({ db: {} }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  manipulateAsync: jest.fn(async () => ({ base64: 'QUJD', width: 400, height: 400 })),
}));

const { resetMockDb, seedMockDb, getMockDb } = require('../../__mocks__/firebase');
const me = () => getMockDb().get('users/u1');

beforeEach(() => {
  resetMockDb();
  seedMockDb('users/u1', { id: 'u1', displayName: '하늘', coupleId: 'c1', photo: 'data:image/jpeg;base64,OLD' });
});

it('[BR-PF1] 이름은 앞뒤 빈칸을 떼고 저장하고 사진과 연결은 그대로 둔다', async () => {
  await saveProfile('u1', { name: '  바다 ' });
  expect(me()).toEqual({ id: 'u1', displayName: '바다', coupleId: 'c1', photo: 'data:image/jpeg;base64,OLD' });
});

it('[BR-PF1] 빈 이름과 20자를 넘는 이름은 저장하지 않는다', async () => {
  await expect(saveProfile('u1', { name: '   ' })).rejects.toThrow();
  await expect(saveProfile('u1', { name: '가'.repeat(21) })).rejects.toThrow();
  expect(me().displayName).toBe('하늘');
});

it('[BR-PF2] 사진은 작게 줄여 users 문서에 두고, null 이면 뺀다', async () => {
  await saveProfile('u1', { photoUri: 'file:///me.jpg' });
  expect(me().photo).toBe('data:image/jpeg;base64,QUJD');
  await saveProfile('u1', { photoUri: null });
  expect(me()).toMatchObject({ displayName: '하늘', photo: null });
});
