// 받은 사진을 이 휴대폰에 남긴다(ADR-049). 앱을 다시 켜도 서버에서 다시 받지 않는다.
//   {앱만 쓰는 캐시 폴더}/photos/{uid}_{coupleId}/{이름}.jpg
// 폴더가 사진의 주인이라 남의 것은 폴더째 지운다. 파일의 시각은 마지막으로 본 날이다.
// 캐시 폴더는 기기 백업에 들어가지 않고, 자리가 모자라면 휴대폰이 스스로 비울 수 있다. 없어졌으면 다시 받는다.
// 화면에는 파일의 주소가 아니라 내용을 준다. 막 받은 사진과 같은 길로 그려지고, 보는 사이 파일을 정리해도 화면은 그대로다.
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

/** 이만큼까지 남긴다. 넘으면 오래 안 본 것부터 지워 3/4 으로 줄인다. */
export const MAX_BYTES = 200 * 1024 * 1024;
const DAY = 24 * 3600 * 1000;
/** 이만큼 안 본 것은 자리가 남아도 지운다. 상대가 지운 사진은 이 휴대폰이 알 수 없는데, 다시 열 수 없으니 이때 사라진다. */
export const MAX_AGE = 30 * DAY;
/** 정리는 첫 화면이 다 뜬 뒤에, 화면이 멈추지 않게 이만큼마다 쉬면서 한다. */
const TIDY_AFTER = 10_000;
const AT_ONCE = 25;
/** 사진을 올릴 때 고르고 찍고 줄이는 부품이 캐시 폴더에 만들어 두는 사본. 스스로 지우지 않아 쌓이고, 올린 뒤에는 쓰지 않는다. */
const COPIES = ['ImagePicker', 'ImageManipulator', 'Camera'];
const PHOTO = /\.(jpe?g|png|hei[cf]|gif|webp)$/i;

function deleteCopies(): void {
  for (const copy of COPIES.map(folder => new Directory(Paths.cache, folder))) if (copy.exists) copy.delete();
  if (Platform.OS !== 'ios') return;
  // 프로필 사진을 자르는 iPhone 의 화면은 고른 원본을 캐시 폴더가 아니라 앱의 tmp 에 두고 간다.
  const tmp = new Directory(Paths.cache, '..', '..', 'tmp');
  if (tmp.exists) for (const left of tmp.list()) if (left instanceof File && PHOTO.test(left.name)) left.delete();
}

/** 정해진 주인의 폴더 이름. 남길 사람이 없으면 null, 아직 누구인지 모르면 undefined */
let owner: string | null | undefined;
let home: Directory | null = null;
/** 차지한 크기. 정리하면서 세기 전에는 모른다. */
let used: number | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** 사진의 주인을 정하고 남의 사진과 올리고 남은 사본을 모두 지운다. 누구인지 확인한 뒤에만 부른다. */
export function settlePhotoFiles(next: { uid: string; coupleId: string } | null): void {
  const name = next && `${next.uid}_${next.coupleId}`;
  if (name === owner) return;
  closePhotoFiles();
  try {
    const root = new Directory(Paths.cache, 'photos');
    if (root.exists) for (const kept of root.list()) if (kept.name !== name) kept.delete();
    deleteCopies();
    owner = name;
    if (!name) return;
    home = new Directory(root, name);
    timer = setTimeout(() => { void tidyPhotoFiles(); }, TIDY_AFTER);
  } catch (error) {
    // 주인을 정하지 않은 채로 둔다. 다음에 상태가 바뀌거나 앱을 켤 때 다시 지운다.
    console.error('[photos] 휴대폰에 남긴 사진을 지우지 못했어요', error);
  }
}

/** 남긴 것은 그대로 두고 그만 쓴다. */
export function closePhotoFiles(): void {
  clearTimeout(timer);
  owner = undefined; home = null; used = null;
}

/** 이름은 문서 ID 로 짓는다. 다른 폴더를 가리킬 수 있는 글자가 있으면 남기지 않는다. */
const at = (name: string) => (home && /^[\w-]+$/.test(name) ? new File(home, `${name}.jpg`) : null);

/** 남겨 둔 사진의 base64. 없거나 읽지 못하면 null */
export function readPhotoFile(name: string): string | null {
  try {
    const file = at(name);
    const base64 = file?.exists ? file.base64Sync() : '';
    if (!file || !base64) return null;
    markSeen(file);
    return base64;
  } catch {
    return null;
  }
}

/** 본 날을 적는다. 하루에 한 번이면 된다. 시각만 바꾸는 기능이 없어 마지막 한 바이트를 그대로 다시 쓴다. */
function markSeen(file: File): void {
  if (Date.now() - (file.modificationTime ?? 0) < DAY) return;
  try {
    const handle = file.open(FileMode.ReadWrite);
    try {
      const last = (handle.size ?? 0) - 1;
      handle.offset = last;
      const byte = handle.readBytes(1);
      handle.offset = last;
      handle.writeBytes(byte);
    } finally { handle.close(); }
  } catch { /* 다음에 볼 때 다시 적는다 */ }
}

/** 사진을 남긴다. 자리가 없어 남기지 못해도 지금 보는 데에는 문제가 없으므로 알리지 않는다. */
export function writePhotoFile(name: string, base64: string): void {
  try {
    const file = at(name);
    if (!home || !file) return;
    home.create({ intermediates: true, idempotent: true });
    // 다 적은 뒤에 이름을 붙인다. 적다가 앱이 꺼져도 반쪽짜리를 사진으로 읽지 않는다.
    const part = new File(home, `${name}.part`);
    part.write(base64, { encoding: 'base64' });
    if (file.exists) file.delete();
    part.rename(file.name);
    if (used === null) return;
    used += base64.length * 0.75;
    if (used > MAX_BYTES) void tidyPhotoFiles();
  } catch { /* 다음에 볼 때 다시 받는다 */ }
}

export function deletePhotoFile(name: string): void {
  try {
    const file = at(name);
    if (file?.exists) file.delete();
  } catch (error) {
    console.error('[photos] 휴대폰에 남긴 사진을 지우지 못했어요', error);
  }
}

/** 적다 만 조각과 오래 안 본 것을 지우고, 그래도 넘치면 오래 안 본 것부터 더 지운다. 보고 있는 사진은 메모리에도 있어 화면은 그대로다. */
export async function tidyPhotoFiles(): Promise<void> {
  const folder = home;
  if (!folder) return;
  used = null; // 정리하는 동안 또 시작하지 않는다
  let done = 0;
  /** 쉬는 사이 주인이 바뀌었으면 false */
  const rest = async () => {
    if (++done % AT_ONCE === 0) await new Promise(next => setTimeout(next));
    return home === folder;
  };
  try {
    const kept: { file: File; size: number; seen: number }[] = [];
    let total = 0;
    for (const name of folder.info().files ?? []) {
      if (!await rest()) return;
      const file = new File(folder, name);
      const { exists, size = 0, modificationTime = 0 } = file.info();
      if (exists && !name.endsWith('.jpg')) file.delete();
      else if (exists) { kept.push({ file, size, seen: modificationTime }); total += size; }
    }
    const goal = total > MAX_BYTES ? MAX_BYTES * 0.75 : MAX_BYTES;
    for (const { file, size, seen } of kept.sort((a, b) => a.seen - b.seen)) {
      if (total <= goal && Date.now() - seen < MAX_AGE) break;
      if (!await rest()) return;
      if (file.exists) file.delete();
      total -= size;
    }
    used = total;
  } catch (error) {
    console.error('[photos] 휴대폰에 남긴 사진을 정리하지 못했어요', error);
  }
}
