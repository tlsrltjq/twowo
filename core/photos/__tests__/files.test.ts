/**
 * ADR-049: 받은 사진을 휴대폰에 남기는 core/photos/files 단위 테스트.
 * 본 날(파일의 시각)과 이름 바꾸기가 중요해, 이 PC의 임시 폴더에 진짜 파일로 해 본다.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { closePhotoFiles, deletePhotoFile, MAX_AGE, MAX_BYTES, readPhotoFile, settlePhotoFiles, tidyPhotoFiles, writePhotoFile } from '../files';

/** 앱의 폴더. 캐시 폴더와 tmp 의 자리는 iPhone 과 같다. */
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'twowo-photos-'));
const mockCache = path.join(home, 'Library', 'Caches');
fs.mkdirSync(mockCache, { recursive: true });
/** 파일 한 바이트를 몇 바이트로 칠지. 200MB 를 진짜로 쓰지 않고 한도를 본다. */
let mockScale = 1;
let mockBroken: string | null = null;

jest.mock('expo-file-system', () => {
  const nodeFs = jest.requireActual<typeof fs>('node:fs'); const nodePath = jest.requireActual<typeof path>('node:path');
  class Entry {
    uri: string;
    constructor(...parts: (string | Entry)[]) { this.uri = nodePath.join(...parts.map(p => (typeof p === 'string' ? p : p.uri))); }
    get name() { return nodePath.basename(this.uri); }
    get exists() { return nodeFs.existsSync(this.uri); }
    get modificationTime() { return this.exists ? nodeFs.statSync(this.uri).mtimeMs : null; }
    delete() {
      if (mockBroken && this.uri.includes(mockBroken)) throw new Error('지울 수 없음');
      nodeFs.rmSync(this.uri, { recursive: true }); // 없으면 던진다
    }
  }
  class File extends Entry {
    get size() { return this.exists ? nodeFs.statSync(this.uri).size * mockScale : null; }
    base64Sync() { return nodeFs.readFileSync(this.uri).toString('base64'); }
    write(text: string, { encoding }: { encoding: BufferEncoding }) { nodeFs.writeFileSync(this.uri, Buffer.from(text, encoding)); }
    rename(name: string) {
      const to = nodePath.join(nodePath.dirname(this.uri), name);
      if (nodeFs.existsSync(to)) throw new Error('이미 있음'); // 두 휴대폰 모두 덮어쓰지 않고 던진다
      nodeFs.renameSync(this.uri, to); this.uri = to;
    }
    info() { return this.exists ? { exists: true, size: this.size, modificationTime: this.modificationTime } : { exists: false }; }
    open() {
      const fd = nodeFs.openSync(this.uri, 'r+'); let at = 0;
      return {
        size: nodeFs.fstatSync(fd).size,
        get offset() { return at; }, set offset(to: number) { if (to < 0) throw new Error('자리가 없음'); at = to; },
        readBytes: (n: number) => { const b = new Uint8Array(n); at += nodeFs.readSync(fd, b, 0, n, at); return b; },
        writeBytes: (b: Uint8Array) => { at += nodeFs.writeSync(fd, b, 0, b.length, at); },
        close: () => nodeFs.closeSync(fd),
      };
    }
  }
  class Directory extends Entry {
    create() { nodeFs.mkdirSync(this.uri, { recursive: true }); }
    list() { return nodeFs.readdirSync(this.uri, { withFileTypes: true }).map(e => (e.isDirectory() ? new Directory(this, e.name) : new File(this, e.name))); }
    info() { return this.exists ? { exists: true, files: nodeFs.readdirSync(this.uri) } : { exists: false }; }
  }
  return { File, Directory, FileMode: { ReadWrite: 'rw' }, Paths: { get cache() { return mockCache; } } };
});

const ours = { uid: 'a', coupleId: 'pair' };
const folder = path.join(mockCache, 'photos', 'a_pair');
const files = () => (fs.existsSync(folder) ? fs.readdirSync(folder).sort() : []);
/** 마지막으로 본 지 days 일 된 사진을 남겨 둔다 */
const keep = (name: string, days: number, content = 'QUJD') => {
  writePhotoFile(name, content);
  const seen = (Date.now() - days * 24 * 3600 * 1000) / 1000;
  fs.utimesSync(path.join(folder, `${name}.jpg`), seen, seen);
};
const daysSince = (name: string) => (Date.now() - fs.statSync(path.join(folder, `${name}.jpg`)).mtimeMs) / 24 / 3600 / 1000;
/** 앱을 껐다 켠다 */
const restart = () => { closePhotoFiles(); settlePhotoFiles(ours); };

beforeEach(() => {
  mockScale = 1; mockBroken = null;
  closePhotoFiles();
  fs.rmSync(path.join(mockCache, 'photos'), { recursive: true, force: true });
  settlePhotoFiles(ours);
});
afterEach(() => { closePhotoFiles(); jest.useRealTimers(); jest.restoreAllMocks(); });
afterAll(() => fs.rmSync(home, { recursive: true, force: true }));

describe('남기고 읽기', () => {
  it('[BR-PV6] 남긴 사진은 앱을 다시 켜도 그대로 읽는다', () => {
    writePhotoFile('p1', 'QUJD');
    restart();
    expect(readPhotoFile('p1')).toBe('QUJD');
    expect(readPhotoFile('p2')).toBeNull();
  });

  it('[BR-PV6] 누구의 사진인지 정하기 전에는 남기지도 읽지도 않는다', () => {
    writePhotoFile('p1', 'QUJD');
    closePhotoFiles();
    expect(readPhotoFile('p1')).toBeNull();
    writePhotoFile('p2', 'QUJD');
    settlePhotoFiles(ours);
    expect(files()).toEqual(['p1.jpg']);
  });

  it('[BR-PV6] 적다가 앱이 꺼진 반쪽짜리와 빈 파일은 사진으로 읽지 않고, 다시 받으면 제대로 남는다', async () => {
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'half.part'), 'x'); fs.writeFileSync(path.join(folder, 'empty.jpg'), '');
    expect(readPhotoFile('half')).toBeNull();
    expect(readPhotoFile('empty')).toBeNull();
    writePhotoFile('half', 'QUJD'); writePhotoFile('empty', 'QUJD');
    expect(readPhotoFile('half')).toBe('QUJD');
    expect(readPhotoFile('empty')).toBe('QUJD');
    fs.writeFileSync(path.join(folder, 'left.part'), 'x');
    await tidyPhotoFiles();
    expect(files()).toEqual(['empty.jpg', 'half.jpg']);
  });

  it('[BR-PV6] 다른 폴더를 가리키는 이름은 쓰지 않는다', () => {
    for (const name of ['../out', '..%2Fout', 'a/b', '']) { writePhotoFile(name, 'QUJD'); expect(readPhotoFile(name)).toBeNull(); }
    expect(fs.existsSync(path.join(mockCache, 'photos', 'out.jpg'))).toBe(false);
    expect(files()).toEqual([]);
  });

  it('[BR-PV6] 남길 자리가 없어도 앱은 그대로 돌아간다', () => {
    fs.mkdirSync(path.dirname(folder), { recursive: true }); fs.writeFileSync(folder, '폴더가 있을 자리를 막음');
    expect(() => writePhotoFile('p1', 'QUJD')).not.toThrow();
    expect(readPhotoFile('p1')).toBeNull();
    fs.rmSync(folder);
  });
});

describe('남의 사진 지우기', () => {
  it.each([['로그아웃·끊김·계정 삭제', null], ['다른 커플', { uid: 'a', coupleId: 'new' }], ['다른 계정', { uid: 'b', coupleId: 'pair' }]])('[BR-S2] %s 뒤에는 파일이 남지 않는다', (_, next) => {
    writePhotoFile('p1', 'QUJD');
    settlePhotoFiles(next);
    expect(fs.readdirSync(path.join(mockCache, 'photos'))).toEqual([]);
    settlePhotoFiles(ours);
    expect(readPhotoFile('p1')).toBeNull();
  });

  it('[BR-S2] 지우지 못했으면 다음에 다시 지운다', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    writePhotoFile('p1', 'QUJD');
    mockBroken = 'a_pair';
    settlePhotoFiles(null);
    expect(error).toHaveBeenCalledTimes(1);
    expect(files()).toEqual(['p1.jpg']);
    mockBroken = null;
    settlePhotoFiles(null);
    expect(files()).toEqual([]);
  });

  it('[BR-S2] 사진을 올리느라 고르고 찍고 줄이며 생긴 사본은 앱을 다시 켜거나 로그아웃하면 지운다. 쓰는 동안에는 둔다', () => {
    const copies = ['ImagePicker', 'ImageManipulator', 'Camera'].map(name => path.join(mockCache, name, 'copy.jpg'));
    const make = () => copies.forEach(copy => { fs.mkdirSync(path.dirname(copy), { recursive: true }); fs.writeFileSync(copy, 'x'); });
    const left = () => copies.filter(copy => fs.existsSync(copy));
    make();
    settlePhotoFiles(ours);
    expect(left()).toEqual(copies);
    restart();
    expect(left()).toEqual([]);
    make();
    settlePhotoFiles(null);
    expect(left()).toEqual([]);
  });

  it('[BR-S2] iPhone 의 자르는 화면이 앱의 tmp 에 두고 간 원본도 같은 때에 지운다. 사진이 아닌 것은 두고, tmp 가 없어도 된다', () => {
    const tmp = path.join(home, 'tmp');
    const photos = ['031D644F.jpeg', 'B2.JPG', 'C3.png', 'D4.heic'];
    const make = () => { fs.mkdirSync(path.join(tmp, 'TemporaryItems'), { recursive: true }); [...photos, 'upload.data'].forEach(name => fs.writeFileSync(path.join(tmp, name), 'x')); };
    make();
    settlePhotoFiles(ours);
    expect(fs.readdirSync(tmp)).toEqual(expect.arrayContaining(photos)); // 쓰는 동안에는 둔다
    restart();
    expect(fs.readdirSync(tmp).sort()).toEqual(['TemporaryItems', 'upload.data']);
    make();
    settlePhotoFiles(null);
    expect(fs.readdirSync(tmp).sort()).toEqual(['TemporaryItems', 'upload.data']);
    fs.rmSync(tmp, { recursive: true });
    const error = jest.spyOn(console, 'error');
    restart();
    expect(error).not.toHaveBeenCalled();
  });

  it('[BR-PV6] 지운 사진 하나만 없앤다', () => {
    writePhotoFile('p1', 'QUJD'); writePhotoFile('p2', 'QUJD');
    deletePhotoFile('p1'); deletePhotoFile('never');
    expect(files()).toEqual(['p2.jpg']);
  });
});

describe('한도', () => {
  const MB = 1024 * 1024;

  it('[BR-PV6] 한도를 넘으면 오래 안 본 것부터 지워 3/4 으로 줄인다', async () => {
    mockScale = 10 * MB; // 한 장(3바이트)이 30MB
    ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'].forEach((name, i) => keep(name, i + 1));
    await tidyPhotoFiles();
    expect(files()).toEqual(['d1.jpg', 'd2.jpg', 'd3.jpg', 'd4.jpg', 'd5.jpg']);
    await tidyPhotoFiles();
    expect(files()).toHaveLength(5);
  });

  it('[BR-PV6] 오래된 사진도 다시 보면 가장 나중에 지운다. 내용은 그대로다', async () => {
    mockScale = 10 * MB;
    ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'].forEach((name, i) => keep(name, i + 1));
    expect(readPhotoFile('d7')).toBe('QUJD');
    expect(daysSince('d7')).toBeLessThan(0.01);
    expect(readPhotoFile('d7')).toBe('QUJD');
    await tidyPhotoFiles();
    expect(files()).toEqual(['d1.jpg', 'd2.jpg', 'd3.jpg', 'd4.jpg', 'd7.jpg']);
  });

  it('[BR-PV6] 오늘 이미 본 사진은 볼 때마다 고쳐 쓰지 않는다', () => {
    keep('p1', 0.5);
    readPhotoFile('p1');
    expect(daysSince('p1')).toBeGreaterThan(0.4);
  });

  it('[BR-PV6] 쓰는 중에 한도를 넘으면 바로 정리한다', async () => {
    mockScale = MAX_BYTES / 3;
    keep('old', 2);
    await tidyPhotoFiles(); // 꽉 찼지만 넘지는 않았다
    expect(files()).toEqual(['old.jpg']);
    writePhotoFile('new', 'QUJD');
    await new Promise(done => setTimeout(done));
    expect(files()).not.toContain('old.jpg');
  });

  it('[BR-PV6] 한 달 동안 안 본 것은 자리가 남아도 지운다. 상대가 지워 다시 열 수 없는 사진도 이때 사라진다', async () => {
    const month = MAX_AGE / 24 / 3600 / 1000;
    keep('gone', month + 1); keep('lately', month - 1);
    await tidyPhotoFiles();
    expect(files()).toEqual(['lately.jpg']);
  });

  it('[BR-PV6] 정리는 켜고 잠시 뒤에 스스로 한다. 정리하는 사이 로그아웃하면 멈춘다', async () => {
    for (let i = 0; i < 60; i++) keep(`p${i}`, 40);
    jest.useFakeTimers();
    restart();
    await jest.advanceTimersByTimeAsync(9_000);
    expect(files()).toHaveLength(60);
    await jest.advanceTimersByTimeAsync(2_000);
    expect(files()).toEqual([]);
    jest.useRealTimers();

    for (let i = 0; i < 60; i++) keep(`p${i}`, 40);
    const tidying = tidyPhotoFiles();
    closePhotoFiles();
    await tidying;
    expect(files().length).toBeGreaterThan(0);
  });
});
