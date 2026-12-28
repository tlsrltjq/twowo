import AsyncStorage from '@react-native-async-storage/async-storage';

/** 연결한 뒤에 남은 걸음: 사귄 날, 그다음 커버 사진. 건너뛴 것도 지난 것으로 친다. */
export type SetupStep = 'since' | 'cover';

interface Saved { coupleId: string; step: SetupStep }

// 앱을 닫았다 열어도 마친 걸음부터 이어 간다. 초대를 만들 때와 코드로 들어갈 때 적고, 다 지나면 지운다.
// 적힌 것이 없는 커플(이 흐름이 생기기 전에 이어졌거나 다른 휴대폰에서 로그인한 경우)은 바로 오늘 탭으로 간다.
const key = (uid: string) => `setup:${uid}`;

export async function recallSetup(uid: string, coupleId: string): Promise<SetupStep | null> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(key(uid))) ?? 'null') as Saved | null;
    return saved?.coupleId === coupleId ? saved.step : null;
  } catch {
    return null;
  }
}

export async function rememberSetup(uid: string, coupleId: string, step: SetupStep | null): Promise<void> {
  const saved: Saved | null = step && { coupleId, step };
  await (saved ? AsyncStorage.setItem(key(uid), JSON.stringify(saved)) : AsyncStorage.removeItem(key(uid))).catch(() => {});
}
