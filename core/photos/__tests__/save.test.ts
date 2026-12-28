import { saveToDevice } from '../save';

const mockFiles = { writeAsStringAsync: jest.fn(async () => {}), downloadAsync: jest.fn(async () => {}), deleteAsync: jest.fn(async () => {}) };
const mockLibrary = { getPermissionsAsync: jest.fn(), requestPermissionsAsync: jest.fn(), saveToLibraryAsync: jest.fn() };
jest.mock('expo-file-system/legacy', () => ({ cacheDirectory: 'file:///cache/', EncodingType: { Base64: 'base64' }, get writeAsStringAsync() { return mockFiles.writeAsStringAsync; }, get downloadAsync() { return mockFiles.downloadAsync; }, get deleteAsync() { return mockFiles.deleteAsync; } }));
jest.mock('expo-media-library/legacy', () => ({ get getPermissionsAsync() { return mockLibrary.getPermissionsAsync; }, get requestPermissionsAsync() { return mockLibrary.requestPermissionsAsync; }, get saveToLibraryAsync() { return mockLibrary.saveToLibraryAsync; } }));

beforeEach(() => {
  jest.clearAllMocks();
  mockLibrary.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
  mockLibrary.saveToLibraryAsync.mockResolvedValue(undefined);
});

it('[BR-PV4] 넣기만 하는 권한으로 저장하고, 앱의 임시 파일은 지운다', async () => {
  await expect(saveToDevice('data:image/jpeg;base64,QUJD')).resolves.toBe('saved');
  expect(mockLibrary.getPermissionsAsync).toHaveBeenCalledWith(true);
  const [file, data] = mockFiles.writeAsStringAsync.mock.calls[0] as unknown as [string, string];
  expect(data).toBe('QUJD');
  expect(mockLibrary.saveToLibraryAsync).toHaveBeenCalledWith(file);
  expect(mockFiles.deleteAsync).toHaveBeenCalledWith(file, { idempotent: true });
});

it('주소로 된 옛 사진은 내려받아 저장한다', async () => {
  await saveToDevice('https://example.com/a.jpg');
  expect(mockFiles.downloadAsync).toHaveBeenCalledWith('https://example.com/a.jpg', expect.stringContaining('.jpg'));
});

it('[BR-PV4] 처음에는 물어보고, 거절되면 저장하지 않는다', async () => {
  mockLibrary.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
  mockLibrary.requestPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
  await expect(saveToDevice('data:image/jpeg;base64,QUJD')).resolves.toBe('denied');
  mockLibrary.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
  await expect(saveToDevice('data:image/jpeg;base64,QUJD')).resolves.toBe('denied');
  expect(mockLibrary.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(mockLibrary.saveToLibraryAsync).not.toHaveBeenCalled();
});

it('저장에 실패해도 임시 파일은 지우고 알린다', async () => {
  mockLibrary.saveToLibraryAsync.mockRejectedValue(new Error('공간 부족'));
  await expect(saveToDevice('data:image/jpeg;base64,QUJD')).rejects.toThrow('공간 부족');
  expect(mockFiles.deleteAsync).toHaveBeenCalledTimes(1);
});
