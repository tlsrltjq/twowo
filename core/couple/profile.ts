import { doc, setDoc } from 'firebase/firestore';

import { db } from '../config/firebase';
import { encodeJpeg, toDataUrl } from '../photos';

export const NAME_MAX = 20;
/** 긴 변 400. users 문서 안에 두므로 작게 만든다. */
const PHOTO_SIDE = 400;
const PHOTO_MAX_CHARS = 120_000;

/**
 * 이름과 프로필 사진. 사진은 커플이 되기 전에도 고를 수 있어 couples 가 아니라 users 문서에 data URL 로 둔다.
 * photoUri 를 null 로 주면 사진을 뺀다. 주지 않은 값은 그대로 둔다.
 */
export async function saveProfile(uid: string, patch: { name?: string; photoUri?: string | null }): Promise<void> {
  const data: Record<string, unknown> = {};
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name || name.length > NAME_MAX) throw new Error(`이름은 1~${NAME_MAX}자로 적어 주세요`);
    data.displayName = name;
  }
  if (patch.photoUri === null) data.photo = null;
  else if (patch.photoUri !== undefined) {
    const encoded = await encodeJpeg(patch.photoUri, { maxSide: PHOTO_SIDE, quality: 0.7, maxChars: PHOTO_MAX_CHARS });
    data.photo = toDataUrl(encoded.base64);
  }
  await setDoc(doc(db, 'users', uid), data, { merge: true });
}
