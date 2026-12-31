import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectFirestoreEmulator as connectLiteEmulator, getFirestore as getLiteFirestore } from 'firebase/firestore/lite';
import { connectStorageEmulator, getStorage } from 'firebase/storage';

import { sendLiteOverXhr } from './liteFetch';

/**
 * 개발 빌드에서만 로컬 에뮬레이터에 붙는다(docs/runbook.md 11절). 배포 빌드에서는 값이 있어도 무시한다.
 * 포트는 firebase.emulator.json 과 같다.
 */
const emulatorHost = __DEV__ ? process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST : undefined;
const EMULATOR_PORT = { auth: 9098, firestore: 8085, storage: 9198 };

/** 에뮬레이터에 붙을 때는 운영 값을 아예 쓰지 않는다. 연결이 빠져도 운영 서버로 가지 않게 하기 위해서다. */
const EMULATOR_CONFIG = {
  apiKey:        'demo',
  projectId:     'demo-coupleapp',
  appId:         'demo',
  storageBucket: 'demo-coupleapp.appspot.com',
};

const productionConfig = {
  apiKey:            process.env.EXPO_PUBLIC_FIREBASE_API_KEY!,
  authDomain:        process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN!,
  projectId:         process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID!,
  storageBucket:     process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET!,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!,
  appId:             process.env.EXPO_PUBLIC_FIREBASE_APP_ID!,
  ...(process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID
    ? { measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID }
    : {}),
};

const isFirst = getApps().length === 0;
const app     = isFirst ? initializeApp(emulatorHost ? EMULATOR_CONFIG : productionConfig) : getApp();

// firebase/auth 래퍼에는 react-native exports 조건이 없어 브라우저 빌드를 사용.
// @firebase/auth는 react-native 조건부 빌드(dist/rn/index.js)가 있으므로 직접 사용.
function buildAuth() {
  if (!isFirst) return getAuth(app);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getReactNativePersistence } = require('@firebase/auth') as {
      getReactNativePersistence: (s: typeof AsyncStorage) => unknown;
    };
    if (typeof getReactNativePersistence === 'function') {
      return initializeAuth(app, {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        persistence: getReactNativePersistence(AsyncStorage) as any,
      });
    }
  } catch {
    // fallthrough
  }
  if (__DEV__) console.warn('[firebase] getReactNativePersistence unavailable, using in-memory auth');
  return initializeAuth(app, {});
}

export const auth    = buildAuth();
export const db      = getFirestore(app);
/** 읽은 것을 메모리에 남기지 않는 Firestore. 많이 읽고 바로 버리는 기록 내보내기만 쓴다(ADR-050). */
export const liteDb  = getLiteFirestore(app);
export const storage = getStorage(app);

sendLiteOverXhr();
if (isFirst && emulatorHost) {
  connectAuthEmulator(auth, `http://${emulatorHost}:${EMULATOR_PORT.auth}`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, EMULATOR_PORT.firestore);
  connectLiteEmulator(liteDb, emulatorHost, EMULATOR_PORT.firestore);
  connectStorageEmulator(storage, emulatorHost, EMULATOR_PORT.storage);
} else if (isFirst) {
  // App Check: DEV는 debug token 자동 생성, PROD는 App Attest 준비 전까지 생략 (ADR-025)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { setupAppCheck } = require('./app-check') as { setupAppCheck: (a: typeof app) => void };
  setupAppCheck(app);
}

if (__DEV__) {
  // 경고로 찍으면 켤 때마다 개발 빌드의 탭 바를 경고 띠가 가린다.
  // eslint-disable-next-line no-console
  console.info('[firebase] initialized project:', app.options.projectId, emulatorHost ? `(emulator ${emulatorHost})` : '');
}
