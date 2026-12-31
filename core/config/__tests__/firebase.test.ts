const mockInitializeApp = jest.fn((config: object) => ({ options: config }));
const mockConnectAuth = jest.fn();
const mockConnectFirestore = jest.fn();
const mockConnectLite = jest.fn();
const mockConnectStorage = jest.fn();
const mockSetupAppCheck = jest.fn();
const mockSendLite = jest.fn();

jest.mock('firebase/app', () => ({
  getApp: jest.fn(), getApps: () => [], initializeApp: (config: object) => mockInitializeApp(config),
}));
jest.mock('firebase/auth', () => ({
  getAuth: jest.fn(), initializeAuth: () => ({}), connectAuthEmulator: (...args: unknown[]) => mockConnectAuth(...args),
}));
jest.mock('firebase/firestore', () => ({
  getFirestore: () => ({}), connectFirestoreEmulator: (...args: unknown[]) => mockConnectFirestore(...args),
}));
jest.mock('firebase/firestore/lite', () => ({
  getFirestore: () => ({}), connectFirestoreEmulator: (...args: unknown[]) => mockConnectLite(...args),
}));
jest.mock('firebase/storage', () => ({
  getStorage: () => ({}), connectStorageEmulator: (...args: unknown[]) => mockConnectStorage(...args),
}));
jest.mock('../liteFetch', () => ({ sendLiteOverXhr: () => mockSendLite() }));
jest.mock('../app-check', () => ({ setupAppCheck: (app: unknown) => mockSetupAppCheck(app) }));

const env = process.env;
const load = () => jest.isolateModules(() => { require('../firebase'); });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'info').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  process.env = { ...env, EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'real-project', EXPO_PUBLIC_FIREBASE_API_KEY: 'real-key' };
});
afterEach(() => {
  process.env = env;
  (globalThis as { __DEV__?: boolean }).__DEV__ = true;
  jest.restoreAllMocks();
});

describe('로컬 에뮬레이터 연결', () => {
  it('개발 빌드에서 주소를 주면 운영 값 없이 에뮬레이터에만 붙는다', () => {
    process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST = '127.0.0.1';
    load();

    expect(mockInitializeApp).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'demo-coupleapp' }));
    expect(JSON.stringify(mockInitializeApp.mock.calls)).not.toContain('real-');
    expect(mockConnectAuth).toHaveBeenCalledWith(expect.anything(), 'http://127.0.0.1:9098', { disableWarnings: true });
    expect(mockConnectFirestore).toHaveBeenCalledWith(expect.anything(), '127.0.0.1', 8085);
    expect(mockConnectLite).toHaveBeenCalledWith(expect.anything(), '127.0.0.1', 8085);
    expect(mockConnectStorage).toHaveBeenCalledWith(expect.anything(), '127.0.0.1', 9198);
    expect(mockSetupAppCheck).not.toHaveBeenCalled();
  });

  it('주소가 없으면 지금까지처럼 운영 프로젝트를 쓴다', () => {
    load();
    expect(mockInitializeApp).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'real-project' }));
    expect(mockConnectFirestore).not.toHaveBeenCalled();
    expect(mockConnectLite).not.toHaveBeenCalled();
    expect(mockSetupAppCheck).toHaveBeenCalled();
  });

  it('배포 빌드에서는 주소가 남아 있어도 무시한다', () => {
    process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST = '127.0.0.1';
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    load();
    expect(mockInitializeApp).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'real-project' }));
    expect(mockSendLite).toHaveBeenCalledTimes(1);
    expect(mockConnectAuth).not.toHaveBeenCalled();
    expect(mockConnectFirestore).not.toHaveBeenCalled();
    expect(mockConnectLite).not.toHaveBeenCalled();
    expect(mockConnectStorage).not.toHaveBeenCalled();
  });
});
