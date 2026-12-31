/**
 * Firebase 단위 테스트용 in-memory mock.
 * 통합 테스트는 이 mock 을 *사용하지 않고* 실제 에뮬레이터에 연결한다.
 *
 * 사용:
 *   jest.mock('firebase/firestore');   // → 자동으로 이 파일이 로드됨
 *   // 또는 setup 파일에서 한 번에 모킹
 */

type DocRef = { path: string; id: string };
type QueryRef = { __collection: string; __filters: [string, string, any][] };

const store = new Map<string, Record<string, any>>();
const listeners = new Map<string, Set<(snap: any) => void>>();
const queryListeners = new Set<() => void>();
const noMeta = { fromCache: false, hasPendingWrites: false };

/** 실제 Firestore 처럼, Date 로 넣은 값도 읽을 때는 Timestamp 로 나온다. */
const read = (value: any): any => {
  if (value instanceof Date) return Timestamp.fromDate(value);
  if (Array.isArray(value)) return value.map(read);
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype && typeof value.toDate !== 'function') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, read(v)]));
  }
  return value;
};

/**
 * 켠 뒤로 서버와 한 번도 맞춰 보지 못한 상태. 실제 SDK 처럼 구독에는 이 기기에 남은 것(cached)만 "확인하지 못함"으로 오고,
 * 없는 문서는 "없음(확인하지 못함)"으로 온다. 문서 하나를 읽으면 unavailable 로 실패한다.
 * null 로 되돌리면 서버의 답이 온다. 내용이 그대로면 저장 상태까지 듣겠다고 한 구독에만 온다.
 */
let mockCached: string[] | null = null;
const unconfirmed = new Set<() => void>();
export const setMockCold = (cached: string[] | null) => {
  mockCached = cached;
  if (cached !== null) return;
  const all = [...unconfirmed];
  unconfirmed.clear();
  all.forEach(tell => tell());
};
const onDevice = (path: string) => mockCached === null || mockCached.includes(path);
const offlineMeta = { fromCache: true, hasPendingWrites: false };

const emitDoc = (path: string) => {
  if (!onDevice(path)) return; // 끊긴 동안 서버에서 바뀐 것은 이어진 뒤에야 온다
  const data = read(store.get(path));
  listeners.get(path)?.forEach(cb => cb({
    exists: () => data !== undefined,
    data:   () => data,
    id:     path.split('/').pop(),
    ref:    { path, id: path.split('/').pop() },
    metadata: mockCached === null ? noMeta : offlineMeta,
  }));
  queryListeners.forEach(tell => tell());
};

const failure = (code: string) => Object.assign(new Error(code), { code });

/**
 * 서버의 답을 기다리는 쓰기. 실제 SDK 처럼 이 기기에는 바로 보이고, 답이 올 때까지 끝나지 않으며, 서버가 넣는 시각은 비어 있다.
 * setMockHolding(true) 뒤의 setDoc·updateDoc·deleteDoc 이 여기에 걸리고 answerMockWrites 로 한꺼번에 받아들이거나 거절한다.
 * 트랜잭션은 받아들여진 뒤에야 보인다.
 */
const held = new Map<string, { ok: () => void; no: (e: Error) => void; was: Record<string, any> | undefined }>();
const heldCommits = new Set<{ ok: () => void; no: (e: Error) => void }>();
let mockHolding = false;
export const setMockHolding = (on: boolean) => { mockHolding = on; };
export const answerMockWrites = (accepted: boolean) => {
  const all = [...held], commits = [...heldCommits];
  held.clear(); heldCommits.clear();
  for (const [path, { ok, no, was }] of all) {
    if (accepted) { if (store.has(path)) store.set(path, atCommit(store.get(path)!)); ok(); emitDoc(path); continue; }
    no(failure('permission-denied'));
    setImmediate(() => { if (was) store.set(path, was); else store.delete(path); emitDoc(path); }); // 거절을 먼저 알리고, 그다음에 쓰기 전으로 돌아간다
  }
  for (const { ok, no } of commits) if (accepted) ok(); else no(failure('permission-denied'));
};
/** 붙잡아 두는 중이거나 끊겨 있으면 답이 올 때까지 끝나지 않는 약속. 끊겨서 기다리던 것은 이어지면 닿는다. */
const waitForServer = (path: string, was: Record<string, any> | undefined) =>
  mockHolding || mockOffline ? new Promise<void>((ok, no) => { held.set(path, { ok, no, was: held.has(path) ? held.get(path)!.was : was }); }) : undefined;
const stamped = new WeakSet<object>();
const mapStamps = (data: Record<string, any>, to: () => Date | null) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v && typeof v === 'object' && stamped.has(v) ? to() : v]));
const unstamped = (data: Record<string, any>) => mapStamps(data, () => null);
/** 서버가 넣는 시각은 보낸 때가 아니라 받아들인 때다 */
const atCommit = (data: Record<string, any>) => mapStamps(data, serverTimestamp);

export const resetMockDb = () => {
  store.clear(); listeners.clear(); queryListeners.clear(); held.clear(); heldCommits.clear(); unconfirmed.clear(); mockHolding = false; mockCached = null; _autoId = 1;
};
export const seedMockDb  = (path: string, data: Record<string, any>) => { store.set(path, data); emitDoc(path); };
export const getMockDb   = () => new Map(store);

/** doc(db, 'a', 'b') · doc(db, 'a/b') · doc(목록) · doc(목록, 'b') */
export const doc = jest.fn((from: any, ...segments: string[]): DocRef => {
  const base: string | undefined = (from as QueryRef)?.__collection;
  const parts = [...(base !== undefined ? [base] : []), ...(segments.length ? segments : [`auto_${_autoId++}`])];
  const path = parts.join('/');
  return { path, id: path.slice(path.lastIndexOf('/') + 1) };
});

export const collection = jest.fn((_db: any, ...segments: string[]): QueryRef => ({
  __collection: segments.join('/'), __filters: [],
}));

export const getDoc = jest.fn(async (ref: DocRef) => {
  if (!onDevice(ref.path)) throw Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' });
  const data = read(store.get(ref.path));
  return { exists: () => data !== undefined, data: () => data, id: ref.id, ref };
});
export const getDocFromServer = jest.fn(async (ref: DocRef) => fromServer(() => ref) && getDoc(ref));

let _autoId = 1;
export const addDoc = jest.fn(async (colRef: QueryRef, data: Record<string, any>) => {
  const id   = `auto_${_autoId++}`;
  const path = `${colRef.__collection}/${id}`;
  mockCached?.push(path);
  store.set(path, data);
  emitDoc(path);
  return { id, path };
});

export const setDoc = jest.fn(async (ref: DocRef, data: Record<string, any>, opts?: { merge?: boolean }) => {
  mockCached?.push(ref.path); // 이 기기에서 쓴 것은 바로 보인다
  const was = store.get(ref.path);
  if (opts?.merge && store.has(ref.path)) {
    store.set(ref.path, { ...store.get(ref.path), ...data });
  } else {
    store.set(ref.path, data);
  }
  const answer = waitForServer(ref.path, was);
  emitDoc(ref.path);
  await answer;
});

/** 실제 SDK 처럼 'a.b' 는 안쪽 칸만 바꾸고, deleteField() 는 그 칸을 지운다. */
const applyPatch = (data: Record<string, any>, patch: Record<string, any>): Record<string, any> => {
  const out = { ...data };
  for (const [key, value] of Object.entries(patch)) {
    const dot = key.indexOf('.');
    if (dot > 0) out[key.slice(0, dot)] = applyPatch(out[key.slice(0, dot)] ?? {}, { [key.slice(dot + 1)]: value });
    else if (value?.__op === 'deleteField') delete out[key];
    else out[key] = value;
  }
  return out;
};

export const updateDoc = jest.fn(async (ref: DocRef, patch: Record<string, any>) => {
  const was = store.get(ref.path);
  store.set(ref.path, applyPatch(was ?? {}, patch));
  const answer = waitForServer(ref.path, was);
  emitDoc(ref.path);
  await answer;
});

export const deleteDoc = jest.fn(async (ref: DocRef) => {
  const was = store.get(ref.path);
  store.delete(ref.path);
  const answer = waitForServer(ref.path, was);
  emitDoc(ref.path);
  await answer;
});

/**
 * 실제 SDK 처럼, 적은 것은 서버가 받아들인 뒤에 한꺼번에 보이고, 끊겨 있으면 실패하며, 적은 뒤에는 읽을 수 없다.
 * 두 사람이 함께 쓸 때의 격리는 없다. 그것이 중요하면 통합 테스트에서 본다.
 */
export const runTransaction = jest.fn(async (_db: any, updateFn: (tx: any) => Promise<any>) => {
  const writes: { path: string; run: () => Promise<void> }[] = [];
  const add = (path: string, run: () => Promise<void>) => { writes.push({ path, run }); return tx; };
  const tx = {
    get: async (ref: DocRef) => {
      if (writes.length > 0) throw new Error('Firestore transactions require all reads to be executed before all writes.');
      if (mockOffline) throw failure('unavailable');
      return getDoc(ref);
    },
    set: (ref: DocRef, data: any, opts?: any) => add(ref.path, () => setDoc(ref, atCommit(data), opts)),
    update: (ref: DocRef, patch: any) => add(ref.path, () => updateDoc(ref, atCommit(patch))),
    delete: (ref: DocRef) => add(ref.path, () => deleteDoc(ref)),
  };
  const result = await updateFn(tx);
  if (mockOffline) throw failure('unavailable');
  if (mockHolding) await new Promise<void>((ok, no) => { heldCommits.add({ ok, no }); });
  const was = new Map(writes.map(({ path }) => [path, store.get(path)]));
  const holding = mockHolding;
  mockHolding = false; // 이미 받아들여졌다
  try {
    for (const { run } of writes) await run();
  } catch (error) {
    was.forEach((data, path) => { if (data) store.set(path, data); else store.delete(path); emitDoc(path); });
    throw error;
  } finally {
    mockHolding = holding;
  }
  return result;
});

const compare = (op: string, a: any, b: any) => {
  const n = (v: any) => (v && typeof v.toMillis === 'function' ? v.toMillis() : v instanceof Date ? v.getTime() : v);
  const [x, y] = [n(a), n(b)];
  if (op === '==') return x === y;
  if (op === '!=') return x !== y;
  if (x === undefined || x === null) return false;
  return op === '<' ? x < y : op === '<=' ? x <= y : op === '>' ? x > y : op === '>=' ? x >= y : op === 'in' ? b.includes(a) : false;
};

const runQuery = (ref: QueryRef) => {
  const filters = ref.__filters as any[];
  const orders = filters.filter(f => f && '__orderBy' in f);
  const max = filters.find(f => f && '__limit' in f)?.__limit ?? Infinity;
  const after = filters.find(f => f && '__after' in f)?.__after;
  const docs: any[] = [];
  for (const [path, data] of store.entries()) {
    const slash = path.lastIndexOf('/');
    if (path.slice(0, slash) !== ref.__collection) continue;
    const id = path.slice(slash + 1);
    if (!onDevice(path)) continue;
    if (!filters.every(f => !Array.isArray(f) || compare(f[1], f[0] === '__name__' ? id : data[f[0]], f[2]))) continue;
    const waits = held.has(path);
    docs.push({
      data: (options?: { serverTimestamps?: 'estimate' }) => read(waits && !options?.serverTimestamps ? unstamped(data) : data),
      id, metadata: { ...noMeta, hasPendingWrites: waits }, __raw: { ...data, __name__: id }, ref: { path },
    });
  }
  docs.sort((a, b) => {
    for (const { __orderBy: field, __dir: dir } of orders) {
      if (compare('==', a.__raw[field], b.__raw[field])) continue;
      const cmp = compare('<', a.__raw[field], b.__raw[field]) ? -1 : 1;
      return dir === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
  const from = after === undefined ? 0 : docs.findIndex(d => d.id === after) + 1;
  const shown = docs.slice(from, from + max);
  return { docs: shown, metadata: mockCached === null ? noMeta : offlineMeta, empty: shown.length === 0, size: shown.length, docChanges: () => shown, forEach: (cb: (d: any) => void) => shown.forEach(cb) };
};

/** (참조, 콜백) 과 (참조, 옵션, 콜백) 을 모두 받는다. 쿼리도 문서가 바뀌면 다시 알린다. */
export const onSnapshot = jest.fn((ref: DocRef | QueryRef, ...args: any[]) => {
  const cb = args.find(a => typeof a === 'function') as (snap: any) => void;
  const hearsMeta = args.some(a => a?.includeMetadataChanges === true);
  if ('__collection' in ref) {
    // 실제 SDK 처럼, 결과에서 빠진 문서도 바뀐 것으로 알린다.
    let before: any[] = [];
    const tell = () => {
      const snap = runQuery(ref);
      const gone = before.filter(b => !snap.docs.some(d => d.id === b.id));
      before = snap.docs;
      cb({ ...snap, docChanges: () => [...snap.docs, ...gone] });
    };
    const confirm = () => { if (hearsMeta || runQuery(ref).size !== before.length) tell(); };
    queryListeners.add(tell);
    if (mockCached !== null) unconfirmed.add(confirm);
    tell();
    return () => { queryListeners.delete(tell); unconfirmed.delete(confirm); };
  }
  const answer = () => {
    const known = onDevice(ref.path);
    const data = known ? read(store.get(ref.path)) : undefined;
    cb({ exists: () => data !== undefined, data: () => data, id: ref.id, ref, metadata: mockCached === null ? noMeta : offlineMeta });
  };
  const confirm = () => { if (hearsMeta || store.has(ref.path)) answer(); };
  if (!listeners.has(ref.path)) listeners.set(ref.path, new Set());
  listeners.get(ref.path)!.add(cb);
  if (mockCached !== null) unconfirmed.add(confirm);
  answer();
  return () => { listeners.get(ref.path)?.delete(cb); unconfirmed.delete(confirm); };
});

export const serverTimestamp = jest.fn(() => { const now = new Date(); stamped.add(now); return now; });
const stamp = (ms: number) => ({ toMillis: () => ms, toDate: () => new Date(ms), valueOf: () => ms });
export const Timestamp = { now: () => stamp(Date.now()), fromDate: (d: Date) => stamp(d.getTime()), fromMillis: stamp };

export const arrayUnion = (...vals: any[]) => ({ __op: 'arrayUnion', vals });
export const arrayRemove = (...vals: any[]) => ({ __op: 'arrayRemove', vals });
export const deleteField = () => ({ __op: 'deleteField' });

/** 문서 ID 로 거르거나 줄 세울 때 쓰는 칸 이름 */
export const documentId = () => '__name__';
export const limit   = (_n: number) => ({ __limit: _n });
/** 앞 쪽의 마지막 문서 다음부터 */
export const startAfter = (last: { id: string }) => ({ __after: last.id });
export const where   = (field: string, op: string, value: any) => [field, op, value];
export const orderBy = (field: string, dir: 'asc' | 'desc' = 'asc') => ({ __orderBy: field, __dir: dir });
export const query   = (ref: QueryRef, ...filters: any[]) => ({ ...ref, __filters: [...(ref.__filters ?? []), ...filters] });

export const writeBatch = jest.fn((_db: any) => {
  const ops: (() => Promise<void>)[] = [];
  const batch = {
    set:    (ref: DocRef, data: any, opts?: any) => { ops.push(() => setDoc(ref, data, opts)); return batch; },
    update: (ref: DocRef, patch: any)            => { ops.push(() => updateDoc(ref, patch));   return batch; },
    delete: (ref: DocRef)                        => { ops.push(() => deleteDoc(ref));           return batch; },
    commit: async () => { for (const op of ops) await op(); },
  };
  return batch;
});

/** 실제 SDK 처럼, 끊기면 getDocs 는 빈 결과를 돌려주고 서버에 확인하는 읽기는 실패한다. */
let mockOffline = false;
export const setMockOffline = (offline: boolean) => {
  mockOffline = offline;
  if (!offline && !mockHolding) answerMockWrites(true);
};
/** 앱이 스스로 끊어 둔 동안에도 서버에 확인하는 읽기는 실패한다. */
let mockDisabled = false;
export const disableNetwork = jest.fn(async () => { mockDisabled = true; });
export const enableNetwork = jest.fn(async () => { mockDisabled = false; });
const fromServer = <T>(read: () => T): T => { if (mockOffline || mockDisabled) throw failure('unavailable'); return read(); };
export const getDocs = jest.fn(async (q: QueryRef) => runQuery(mockOffline ? { ...q, __collection: '__offline' } : q));
export const getDocsFromServer = jest.fn(async (q: QueryRef) => fromServer(() => runQuery(q)));
export const getCountFromServer = jest.fn(async (q: QueryRef) => fromServer(() => ({ data: () => ({ count: runQuery(q).size }) })));
