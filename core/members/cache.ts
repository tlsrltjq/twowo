import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Couple } from '../couple/types';

// 이 기기가 마지막으로 본 두 사람의 정보. 켜자마자 커버·일수·이름을 그리고, 연결이 끊긴 뒤 상대 이름을 부를 때 쓴다.
export interface CachedMembers {
  coupleId: string;
  couple: Couple;
  users: Record<string, { name: string; photo: string | null }>;
}

const key = (uid: string) => `members:${uid}`;
const DATES = ['createdAt', 'anniversaryDate', 'disconnectedAt'] as const;

export async function recallMembers(uid: string, coupleId: string): Promise<CachedMembers | null> {
  try {
    const raw = await AsyncStorage.getItem(key(uid));
    const saved = raw ? (JSON.parse(raw) as CachedMembers) : null;
    if (saved?.coupleId !== coupleId) return null;
    for (const field of DATES) {
      const value = saved.couple[field] as unknown;
      if (typeof value === 'string') saved.couple[field] = new Date(value);
    }
    return saved;
  } catch {
    return null;
  }
}

export async function rememberMembers(uid: string, value: CachedMembers): Promise<void> {
  await AsyncStorage.setItem(key(uid), JSON.stringify(value)).catch(() => {});
}

export async function forgetMembers(uid: string): Promise<void> {
  await AsyncStorage.removeItem(key(uid)).catch(() => {});
}
