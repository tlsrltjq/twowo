import { deleteDoc } from 'firebase/firestore';

import { getMockDb, resetMockDb, seedMockDb } from '../../../__mocks__/firebase';
import { deleteEvent } from '../../calendar/deleteEvent';
import { deletePhoto } from '../delete';

jest.mock('firebase/firestore', () => require('../../../__mocks__/firebase'));
jest.mock('firebase/storage', () => ({ deleteObject: jest.fn(), ref: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' } }));
jest.mock('../../config/firebase', () => ({ db: {}, storage: {} }));

beforeEach(() => {
  resetMockDb();
  seedMockDb('calendarEvents/e', { coupleId: 'c', title: 'event', photoIds: ['p'] });
  seedMockDb('photos/p', { coupleId: 'c', eventId: 'e', originalUrl: 'fsphoto:c/d' });
  seedMockDb('couples/c/photoData/d', { data: 'QUJD' });
});

describe('[regression] 사진 삭제 실패', () => {
  it.each(['photo', 'event'])('[BR-8] %s 삭제 실패를 숨기지 않고 기록을 보존한다', async target => {
    (deleteDoc as jest.Mock).mockRejectedValueOnce(new Error('permission-denied'));
    await expect(target === 'photo' ? deletePhoto('p') : deleteEvent('e')).rejects.toThrow('permission-denied');
    expect(getMockDb().has('photos/p')).toBe(true);
    expect(getMockDb().has('calendarEvents/e')).toBe(true);
  });
});
