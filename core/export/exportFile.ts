import { Directory, File, FileHandle, FileMode, Paths } from 'expo-file-system';
import { StorageAccessFramework as folders } from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';

import { ExportError } from './error';

/** 이만큼씩 적고 옮긴다. 기록 하나마다 적으면 느리다. */
const AT_ONCE = 1_000_000;
/** 파일을 만드는 동안만 쓰는 폴더. Android 는 남은 자리가 적으면 켜져 있는 앱의 캐시 폴더도 비우므로, 만들던 파일이 사라지지 않게 캐시 밖에 둔다. */
const folder = () => new Directory(Platform.OS === 'ios' ? Paths.cache : Paths.document, 'Export');
/** Android 에 비워 둘 자리. 고른 폴더에 적다가 자리가 모자라면 오류 없이 뒷부분만 사라진다. 휴대폰이 알려 주는 남은 자리에는 앱이 쓸 수 없는 몫도 들어 있어(가상 휴대폰에서 139MB) 넉넉히 잡는다. */
const SPARE = 500_000_000;
/** iPhone 의 공유 창을 그만두면 이보다 빨리 알려 온다(ms) */
const SHEET_ANSWERS_IN = 1000;
/** 만들고 있는 파일 */
let making: File | undefined;
/** 공유 창을 띄운 뒤 앱 화면이 처음 눌릴 때 부를 것 */
let onTouch: (() => void) | undefined;

export interface ExportFile {
  /** 끝에 이어 적는다 */
  write: (text: string) => void;
  /** 저장할 곳을 고르게 하고 거기에 남긴다. 그만두면 false */
  save: () => Promise<boolean>;
  /** 만들던 파일을 지운다. 이미 저장한 것은 그대로다. */
  discard: () => void;
}

/** 만들다가 앱이 꺼져 남은 파일을 지운다. 앱을 켤 때 부른다. */
export function deleteUnfinishedExport(): void {
  if (making) return;
  try {
    if (folder().exists) folder().delete();
  } catch (error) {
    console.error('[export] 만들던 파일을 지우지 못했어요', error);
  }
}

/** size 만큼 더 쓸 자리가 없으면 얼마나 비울지 알린다. iPhone 은 모자랄 때 쓰기가 오류로 끝나므로 미리 재지 않는다. */
function checkRoom(size: number): void {
  if (Platform.OS === 'ios') return;
  const short = size + SPARE - Paths.availableDiskSpace;
  if (short > 0) throw new ExportError(`휴대폰의 저장 공간이 모자라요. ${Math.ceil(short / 100_000_000) * 100}MB쯤 비우고 다시 해 주세요`);
}

/**
 * 기록을 담을 파일을 연다. 다 만든 뒤에 저장할 곳을 묻는다. 고른 곳에 바로 쓰면, 쓰다가 앱이 꺼졌을 때 반쪽짜리가 온전한 파일처럼 남는다.
 * 파일을 열어 둔 채 쓴다. File.write 로 이어 쓰면 iPhone 에서는 자리가 모자랄 때 오류로 돌아오지 않고 앱이 꺼진다.
 */
export function openExportFile(): ExportFile {
  deleteUnfinishedExport();
  checkRoom(0);
  folder().create({ intermediates: true, idempotent: true });
  const file = new File(folder(), `twowo-records-${Date.now()}.json`);
  file.create();
  const handle = file.open(FileMode.WriteOnly);
  making = file;
  const encoder = new TextEncoder();
  let waiting = '';
  const flush = () => { handle.writeBytes(encoder.encode(waiting)); waiting = ''; };
  let sheet: Promise<boolean> | undefined; // 아직 답하지 않은 공유 창
  const erase = () => {
    try { handle.close(); } catch { /* 이미 닫았다 */ }
    if (making !== file) return; // 그사이 새로 만들기 시작했다. 그것이 끝날 때 폴더째 지운다
    making = undefined;
    deleteUnfinishedExport();
  };
  return {
    write: text => { waiting += text; if (waiting.length >= AT_ONCE) flush(); },
    save: async () => {
      flush();
      handle.close();
      checkRoom(file.size);
      if (Platform.OS !== 'ios') return copyToFolder(file);
      sheet = share(file).finally(() => { sheet = undefined; });
      return Promise.race([sheet, closedInSilence()]);
    },
    // 답이 없으면 창이 아직 떠 있을 수도 있다. 저장하려던 파일이 없어지지 않게 답이 온 뒤에 지운다. 끝내 오지 않으면 다음에 내보내거나 앱을 켤 때 지운다.
    discard: () => { if (sheet) sheet.then(erase, erase); else erase(); },
  };
}

/** 앱 화면이 눌릴 때마다 부른다(app/_layout.tsx). */
export const screenTouched = (): void => onTouch?.();

/**
 * iPhone 은 "파일에 저장"을 누르고 창이 바뀌는 순간에 바깥을 누르면, 공유 창만 닫고 끝났다고 알리지 않는다. 그대로 기다리면 앱을 다시 켤 때까지
 * "기록을 모으고 있어요"에 멈추고 연결 끊기와 계정 삭제도 누를 수 없다. 창이 떠 있으면 앱 화면은 눌리지 않으므로, 눌렸는데도 답이 없으면 닫힌 것으로 본다.
 */
const closedInSilence = () => new Promise<boolean>(resolve => {
  onTouch = () => { onTouch = undefined; setTimeout(() => resolve(false), SHEET_ANSWERS_IN); };
});

/** iPhone 은 공유 시트에서 저장할 곳을 고른다. */
async function share(file: File): Promise<boolean> {
  const { action } = await Share.share({ url: file.uri, title: '둘다좋아 기록' });
  return action === Share.sharedAction;
}

/**
 * Android 는 고른 폴더에 옮겨 적는다. 처음에는 "문서" 폴더를 연다. 다 옮기지 못했으면 남은 조각을 지운다.
 * File.copy 는 실패했을 때 어디에 만들다 말았는지 알려 주지 않는다. 고른 폴더의 파일은 열어 두어도 휴대폰이 메모리를 치우며 닫을 수 있어, 조금씩 열고 닫으며 잇는다.
 */
async function copyToFolder(file: File): Promise<boolean> {
  const picked = await folders.requestDirectoryPermissionsAsync(folders.getUriForDirectoryInRoot('Documents'));
  if (!picked.granted) return false;
  const copy = new Directory(picked.directoryUri).createFile(file.name, 'application/json');
  let handle: FileHandle | undefined;
  try {
    handle = file.open(FileMode.ReadOnly);
    for (let piece = handle.readBytes(AT_ONCE); piece.length > 0; piece = handle.readBytes(AT_ONCE)) copy.write(piece, { append: true });
    return true;
  } catch (error) {
    try { copy.delete(); } catch { /* 지우지 못해도 알릴 것은 옮기지 못한 까닭이다 */ }
    throw error;
  } finally {
    handle?.close();
  }
}
