import { Directory } from 'expo-file-system';
import { deleteAsync, StorageAccessFramework as folders, writeAsStringAsync } from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';

import type { CoupleExport } from './coupleExport';
import { shareCoupleExport } from './shareExport';

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/', writeAsStringAsync: jest.fn(), deleteAsync: jest.fn(),
  StorageAccessFramework: { getUriForDirectoryInRoot: (name: string) => `content://${name}`, requestDirectoryPermissionsAsync: jest.fn() },
}));
jest.mock('expo-file-system', () => ({ Directory: jest.fn() }));
const backup: CoupleExport = {
  format: 'twowo-couple-export', version: 1, exportedAt: '2026-11-07', coupleId: 'c',
  couple: {}, records: {}, photoData: {}, missingPhotos: [], externalPhotos: [],
};
beforeEach(() => {
  jest.restoreAllMocks();
  (writeAsStringAsync as jest.Mock).mockReset().mockResolvedValue(undefined);
  (deleteAsync as jest.Mock).mockReset().mockResolvedValue(undefined);
});

describe('shareCoupleExport', () => {
  it('[BR-4] JSON 파일을 공유한 뒤 임시 사본을 삭제한다', async () => {
    jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
    expect(await shareCoupleExport(backup)).toBe(true);
    const uri = (writeAsStringAsync as jest.Mock).mock.calls[0][0];
    expect(JSON.parse((writeAsStringAsync as jest.Mock).mock.calls[0][1])).toEqual(backup);
    expect(Share.share).toHaveBeenCalledWith({ url: uri, title: '둘다좋아 기록' });
    expect(deleteAsync).toHaveBeenCalledWith(uri, { idempotent: true });
  });
  it('[BR-4] 공유 취소를 성공으로 처리하지 않고 임시 사본을 삭제한다', async () => {
    jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.dismissedAction });
    expect(await shareCoupleExport(backup)).toBe(false);
    expect(deleteAsync).toHaveBeenCalledTimes(1);
  });
  it.each(['write', 'share'])('[BR-4] %s 오류를 전파하고 임시 파일 삭제를 시도한다', async stage => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
    if (stage === 'write') (writeAsStringAsync as jest.Mock).mockRejectedValue(new Error('disk full'));
    else share.mockRejectedValue(new Error('share unavailable'));
    await expect(shareCoupleExport(backup)).rejects.toThrow();
    expect(deleteAsync).toHaveBeenCalledTimes(1);
    if (stage === 'write') expect(share).not.toHaveBeenCalled();
  });
});

describe('shareCoupleExport (Android)', () => {
  const pick = folders.requestDirectoryPermissionsAsync as jest.Mock;
  const file = { write: jest.fn(), delete: jest.fn() };
  const create = jest.fn();
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    pick.mockReset().mockResolvedValue({ granted: true, directoryUri: 'content://Documents' });
    file.write.mockReset();
    file.delete.mockReset();
    create.mockReset().mockReturnValue(file);
    (Directory as unknown as jest.Mock).mockReset().mockImplementation(() => ({ createFile: create }));
  });

  it('[BR-4] 고른 폴더에 JSON 파일을 남긴다', async () => {
    const share = jest.spyOn(Share, 'share');
    expect(await shareCoupleExport(backup)).toBe(true);
    expect(Directory).toHaveBeenCalledWith('content://Documents');
    expect(create).toHaveBeenCalledWith(expect.stringMatching(/^twowo-records-\d+\.json$/), 'application/json');
    expect(JSON.parse(file.write.mock.calls[0][0])).toEqual(backup);
    expect(file.delete).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();
  });
  it('[BR-4] 폴더를 고르지 않고 나오면 아무것도 만들지 않는다', async () => {
    pick.mockResolvedValue({ granted: false });
    expect(await shareCoupleExport(backup)).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });
  it.each([false, true])('[BR-4] 다 적지 못하면 남은 조각을 지우고 처음의 오류를 알린다 (조각도 못 지움: %s)', async stuck => {
    file.write.mockImplementation(() => { throw new Error('disk full'); });
    if (stuck) file.delete.mockImplementation(() => { throw new Error('cannot delete'); });
    await expect(shareCoupleExport(backup)).rejects.toThrow('disk full');
    expect(file.delete).toHaveBeenCalledTimes(1);
  });
});
