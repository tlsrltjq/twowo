import AsyncStorage from '@react-native-async-storage/async-storage';

// 이 기기가 서버에서 마지막으로 확인한 연결. 인터넷 없이 켤 때만 쓰고 권한 근거로 쓰지 않는다.
const key = (uid: string) => `last-couple:${uid}`;

export async function recallCoupleId(uid: string): Promise<string | null> {
  return AsyncStorage.getItem(key(uid)).catch(() => null);
}

export async function rememberCoupleId(uid: string, coupleId: string | null): Promise<void> {
  await (coupleId ? AsyncStorage.setItem(key(uid), coupleId) : AsyncStorage.removeItem(key(uid))).catch(() => {});
}
