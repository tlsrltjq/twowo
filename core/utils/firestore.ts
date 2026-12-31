export function tsToDate(value: unknown): Date {
  if (value != null && typeof (value as Record<string, unknown>).toDate === 'function') {
    return (value as { toDate(): Date }).toDate();
  }
  if (value instanceof Date) return value;
  return new Date();
}

/** 다시 읽기까지 쉬는 시간(ms) */
const RETRY_AFTER = [500, 1500];

/**
 * 한 번 읽고 끝나는 읽기를 감싼다. 연결을 한순간 놓치면(앱이 다시 앞으로 올 때, 기지국이 바뀔 때) Firestore 는 다시 해 보지 않고
 * 곧바로 unavailable 로 끝낸다. 잠깐 뒤 두 번까지 다시 읽고, 그래도 안 되거나 서버가 거절하면 그대로 던진다.
 */
export async function steadily<T>(read: () => Promise<T>, waits = RETRY_AFTER): Promise<T> {
  for (const wait of waits) {
    try {
      return await read();
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== 'unavailable') throw error;
    }
    await new Promise(done => setTimeout(done, wait));
  }
  return read();
}
