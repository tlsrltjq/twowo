/**
 * record-export BR-3·4: 기록을 담을 파일을 만들고 저장할 곳에 남기는 core/export/exportFile 단위 테스트.
 * 이어 쓰기와 옮기기를 보려고 이 PC의 임시 폴더에 진짜 파일로 해 본다. 안드로이드에서 고르는 폴더도 임시 폴더 하나로 친다.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { StorageAccessFramework as folders } from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';

import { ExportError } from './error';
import { deleteUnfinishedExport, openExportFile, screenTouched } from './exportFile';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'twowo-export-'));
const mockCache = path.join(home, 'cache');
const mockFiles = path.join(home, 'files');
/** 만드는 동안만 쓰는 폴더 */
const making = () => path.join(Platform.OS === 'ios' ? mockCache : mockFiles, 'Export');
const picked = path.join(home, 'picked');
/** 자리가 모자라는 때 */
let mockFull: 'making' | 'copying' | null = null;
let mockCannotDelete = false;
/** 휴대폰이 알려 주는 남은 자리 */
let mockRoom = 0;
/** 한 번에 적은 크기 */
const mockSizes: number[] = [];
/** 고른 폴더에 만든 파일의 이름과 종류. 주소에는 이름이 없는 폴더(Android 10 의 "다운로드")처럼 번호만 준다. */
const mockCreated: string[][] = [];

jest.mock('expo-file-system/legacy', () => ({
  StorageAccessFramework: { getUriForDirectoryInRoot: (name: string) => `content://${name}`, requestDirectoryPermissionsAsync: jest.fn() },
}));
jest.mock('expo-file-system', () => {
  const nodeFs = jest.requireActual<typeof fs>('node:fs'); const nodePath = jest.requireActual<typeof path>('node:path');
  class Entry {
    uri: string;
    constructor(...parts: (string | Entry)[]) { this.uri = nodePath.join(...parts.map(p => (typeof p === 'string' ? p : p.uri))); }
    get name() { return nodePath.basename(this.uri); }
    get exists() { return nodeFs.existsSync(this.uri); }
    get size() { return nodeFs.statSync(this.uri).size; }
    delete() {
      if (mockCannotDelete) throw new Error('지울 수 없음');
      nodeFs.rmSync(this.uri, { recursive: true }); // 없으면 던진다
    }
  }
  class File extends Entry {
    create() { nodeFs.writeFileSync(this.uri, '', { flag: 'wx' }); }
    open(mode: string) {
      const fd = nodeFs.openSync(this.uri, mode === 'w' ? 'r+' : 'r');
      return {
        readBytes: (length: number) => { const bytes = new Uint8Array(length); return bytes.subarray(0, nodeFs.readSync(fd, bytes)); },
        writeBytes: (bytes: Uint8Array) => {
          if (mockFull === 'making') throw new Error('자리가 없음');
          mockSizes.push(nodeFs.writeSync(fd, bytes));
        },
        close: () => nodeFs.closeSync(fd),
      };
    }
    write(bytes: Uint8Array, { append }: { append: boolean }) {
      if (mockFull === 'copying') { nodeFs.appendFileSync(this.uri, bytes.subarray(0, 5)); throw new Error('자리가 없음'); }
      nodeFs.writeFileSync(this.uri, bytes, { flag: append ? 'a' : 'w' });
    }
  }
  class Directory extends Entry {
    create() { nodeFs.mkdirSync(this.uri, { recursive: true }); }
    createFile(name: string, type: string) {
      const file = new File(this, `${mockCreated.push([name, type])}`);
      file.create();
      return file;
    }
  }
  return { File, Directory, FileMode: { ReadOnly: 'r', WriteOnly: 'w' }, Paths: { get cache() { return mockCache; }, get document() { return mockFiles; }, get availableDiskSpace() { return mockRoom; } } };
});

const inside = (folder: string) => (fs.existsSync(folder) ? fs.readdirSync(folder) : []);
/** 기록을 조금씩 적은 파일 */
const made = () => {
  const file = openExportFile();
  ['{"기록":[', '"둘이 ', '함께"', ']}'].forEach(file.write);
  return file;
};

beforeEach(() => {
  jest.restoreAllMocks();
  mockFull = null; mockCannotDelete = false; mockRoom = 10e9; mockSizes.length = 0; mockCreated.length = 0;
  for (const folder of [mockCache, mockFiles, picked]) fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(picked);
});
afterAll(() => { fs.rmSync(home, { recursive: true }); });

describe('기록을 담을 파일', () => {
  it('[BR-3] 사진이 많아도 모아 두지 않고 1백만 자쯤마다 적는다', async () => {
    jest.spyOn(Share, 'share').mockImplementation(async ({ url }) => {
      expect(fs.statSync(url!).size).toBe(40 * 350_000);
      return { action: Share.sharedAction };
    });
    const file = openExportFile();
    for (let i = 0; i < 40; i++) file.write('A'.repeat(350_000));
    expect(await file.save()).toBe(true);
    expect(mockSizes.length).toBeGreaterThan(10);
    expect(Math.max(...mockSizes)).toBeLessThan(1_350_000);
    file.discard();
  });

  it('[BR-4] 적는 중에 자리가 모자라면 오류로 알리고, 버리면 아무것도 남지 않는다', () => {
    mockFull = 'making';
    const file = openExportFile();
    expect(() => file.write('A'.repeat(1_000_000))).toThrow('자리가 없음');
    file.discard();
    expect(inside(making())).toEqual([]);
  });

  it('[BR-4] 만들다가 앱이 꺼져 남은 파일은 앱을 켤 때와 새로 만들 때 지운다. 만드는 중인 것은 건드리지 않는다', () => {
    const leave = () => { fs.mkdirSync(making(), { recursive: true }); fs.writeFileSync(path.join(making(), 'twowo-records-1.json'), '{"반쪽'); };
    deleteUnfinishedExport(); // 남은 것이 없다
    leave();
    deleteUnfinishedExport();
    expect(inside(making())).toEqual([]);
    leave();
    const file = openExportFile();
    const now = inside(making());
    expect(now).toEqual([expect.not.stringContaining('records-1.json')]);
    deleteUnfinishedExport();
    expect(inside(making())).toEqual(now);
    file.discard();
    expect(inside(making())).toEqual([]);
  });

  it('[BR-4] 만들던 파일을 지우지 못해도 이미 끝난 일을 실패로 만들지 않는다', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const file = openExportFile();
    mockCannotDelete = true;
    expect(() => file.discard()).not.toThrow();
    expect(error).toHaveBeenCalledTimes(1);
  });
});

describe('저장할 곳 (iPhone)', () => {
  it('[BR-4] 이어 적은 것이 파일 하나로 공유되고, 끝나면 휴대폰에 남지 않는다', async () => {
    let shared = '';
    const share = jest.spyOn(Share, 'share').mockImplementation(async ({ url }) => { shared = fs.readFileSync(url!, 'utf8'); return { action: Share.sharedAction }; });
    const file = made();
    expect(await file.save()).toBe(true);
    expect(share).toHaveBeenCalledWith({ url: expect.stringMatching(/twowo-records-\d+\.json$/), title: '둘다좋아 기록' });
    expect(JSON.parse(shared)).toEqual({ 기록: ['둘이 함께'] });
    file.discard();
    expect(inside(making())).toEqual([]);
  });

  it('[BR-4] 공유를 그만두면 저장한 것으로 치지 않는다. 공유 창의 오류는 그대로 알린다', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.dismissedAction });
    const first = made();
    expect(await first.save()).toBe(false);
    first.discard();
    share.mockRejectedValue(new Error('share unavailable'));
    const second = made();
    await expect(second.save()).rejects.toThrow('share unavailable');
    second.discard();
    expect(inside(making())).toEqual([]);
  });
});

// "파일에 저장"을 누르고 창이 바뀌는 순간에 바깥을 누르면 iPhone 은 공유 창만 닫고 끝났다고 알리지 않는다. 앱을 다시 켤 때까지 "기록을 모으고 있어요"에 멈췄다.
describe('답 없이 닫힌 공유 창 (iPhone)', () => {
  let answer: (result: { action: 'sharedAction' | 'dismissedAction' }) => void;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Share, 'share').mockImplementation(() => new Promise(resolve => { answer = resolve; }));
  });
  afterEach(() => { jest.useRealTimers(); });
  const saving = () => { const file = made(); const done = jest.fn(); void file.save().then(done); return { file, done }; };

  it('[BR-5][regression] 앱 화면이 눌렸는데도 1초 동안 답이 없으면 닫힌 것으로 보고 끝낸다', async () => {
    screenTouched(); // 공유 창을 띄우기 전에 눌린 것은 세지 않는다
    const { file, done } = saving();
    await jest.advanceTimersByTimeAsync(600_000);
    expect(done).not.toHaveBeenCalled(); // 저장할 곳을 고르는 동안은 얼마든지 기다린다
    screenTouched();
    await jest.advanceTimersByTimeAsync(999);
    expect(done).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledWith(false);
    answer({ action: Share.dismissedAction });
    file.discard();
    await jest.advanceTimersByTimeAsync(0);
    expect(inside(making())).toEqual([]);
  });

  it('[BR-4] 닫힌 것으로 잘못 보았어도 저장하려던 파일은 답이 올 때까지 남긴다', async () => {
    const { file, done } = saving();
    screenTouched();
    await jest.advanceTimersByTimeAsync(1000);
    expect(done).toHaveBeenCalledWith(false);
    file.discard();
    expect(inside(making())).toHaveLength(1);
    answer({ action: Share.sharedAction });
    await jest.advanceTimersByTimeAsync(0);
    expect(inside(making())).toEqual([]);
  });

  it('[BR-4] 끝내 답이 없던 파일은 다음에 내보낸 뒤 함께 지운다. 뒤늦게 답이 와도 새로 만드는 것은 건드리지 않는다', async () => {
    const first = saving();
    screenTouched();
    await jest.advanceTimersByTimeAsync(1000);
    first.file.discard();
    const late = answer;
    const second = saving();
    expect(inside(making())).toHaveLength(2);
    late({ action: Share.dismissedAction });
    await jest.advanceTimersByTimeAsync(0);
    expect(inside(making())).toHaveLength(2);
    answer({ action: Share.sharedAction });
    await jest.advanceTimersByTimeAsync(0);
    expect(second.done).toHaveBeenCalledWith(true);
    second.file.discard();
    expect(inside(making())).toEqual([]);
  });
});

describe('저장할 곳 (Android)', () => {
  const pick = folders.requestDirectoryPermissionsAsync as jest.Mock;
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    pick.mockReset().mockResolvedValue({ granted: true, directoryUri: picked });
  });

  it('[BR-4] 고른 폴더에 온전한 파일을 남긴다. 만들던 것을 버려도 그대로다', async () => {
    const share = jest.spyOn(Share, 'share');
    const file = made();
    const photos = 'A'.repeat(2_500_000);
    file.write(photos);
    expect(inside(making())).toHaveLength(1); // 자리가 모자라면 휴대폰이 비우는 캐시 폴더가 아니다
    expect(inside(mockCache)).toEqual([]);
    expect(inside(picked)).toEqual([]);
    expect(await file.save()).toBe(true);
    file.discard();
    expect(pick).toHaveBeenCalledWith('content://Documents');
    expect(mockCreated).toEqual([[expect.stringMatching(/^twowo-records-\d+\.json$/), 'application/json']]);
    expect(fs.readFileSync(path.join(picked, '1'), 'utf8')).toBe(`{"기록":["둘이 함께"]}${photos}`);
    expect(inside(making())).toEqual([]);
    expect(share).not.toHaveBeenCalled();
  });

  // 고른 폴더에 적다가 자리가 모자라면 Android 는 오류 없이 뒷부분을 잃는다. 가상 휴대폰에서 30MB 가운데 13MB 만 남은 것을 봤다.
  it('[BR-3][regression] 자리가 모자라면 반쪽을 저장했다고 하지 않는다. 시작할 때와 옮기기 전에 얼마나 비울지 알린다', async () => {
    mockRoom = 480e6;
    expect(openExportFile).toThrow(new ExportError('휴대폰의 저장 공간이 모자라요. 100MB쯤 비우고 다시 해 주세요'));
    expect(inside(making())).toEqual([]);
    mockRoom = 502e6;
    const file = made();
    file.write('A'.repeat(3_000_000));
    await expect(file.save()).rejects.toThrow('휴대폰의 저장 공간이 모자라요. 100MB쯤 비우고 다시 해 주세요');
    expect(pick).not.toHaveBeenCalled();
    file.discard();
    expect(inside(making())).toEqual([]);
  });

  it('[BR-4] 폴더를 고르지 않고 나오면 아무것도 만들지 않는다', async () => {
    pick.mockResolvedValue({ granted: false });
    const file = made();
    expect(await file.save()).toBe(false);
    expect(inside(picked)).toEqual([]);
    file.discard();
  });

  it.each([false, true])('[BR-4] 다 옮기지 못하면 고른 폴더의 조각을 지우고 처음의 오류를 알린다 (조각도 못 지움: %s)', async stuck => {
    fs.writeFileSync(path.join(picked, 'mine.json'), '{}');
    const file = made();
    mockFull = 'copying'; mockCannotDelete = stuck;
    await expect(file.save()).rejects.toThrow('자리가 없음');
    expect(inside(picked)).toEqual(stuck ? ['1', 'mine.json'] : ['mine.json']);
    mockCannotDelete = false;
    file.discard();
    expect(inside(making())).toEqual([]);
  });
});
