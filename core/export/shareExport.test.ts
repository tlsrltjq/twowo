import { deleteAsync, writeAsStringAsync } from 'expo-file-system/legacy';
import { Share } from 'react-native';

import type { CoupleExport } from './coupleExport';
import { shareCoupleExport } from './shareExport';

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/', writeAsStringAsync: jest.fn(), deleteAsync: jest.fn(),
}));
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
