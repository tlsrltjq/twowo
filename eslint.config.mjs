import expoConfig from 'eslint-config-expo/flat.js';
import reactHooks from 'eslint-plugin-react-hooks';
import simpleImportSort from 'eslint-plugin-simple-import-sort';

// eslint-plugin-react 가 ESLint v10 context API와 호환 안 됨 → react 플러그인 config 제외.
// react-hooks는 별도 패키지이므로 유지.
const filteredExpoConfig = expoConfig.filter(c => !c.plugins?.['react']);

// @typescript-eslint 플러그인이 선언된 config object를 찾아 프로젝트 규칙 오버라이드
const tsIdx = filteredExpoConfig.findIndex(c => c.plugins?.['@typescript-eslint']);
if (tsIdx !== -1) {
  filteredExpoConfig[tsIdx].rules = {
    ...filteredExpoConfig[tsIdx].rules,
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
  };
}

const NO_HEX = {
  selector: "Literal[value=/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/]",
  message: '직접 HEX 색상 금지. design-system/tokens.ts 토큰을 사용하세요.',
};
const NO_GET_DOCS = {
  selector: "ImportDeclaration[source.value='firebase/firestore'] > ImportSpecifier[imported.name='getDocs']",
  message: 'getDocs 는 인터넷이 없으면 실패하지 않고 빈 결과를 돌려줘요. getDocsFromServer 를 쓰세요.',
};

const NO_RN_TEXT = {
  selector: "ImportDeclaration[source.value='react-native'] > ImportSpecifier[imported.name='Text']",
  message: '글자는 design-system/Text 로 그리세요. 한국어를 낱말 단위로 끊고, 휴대폰의 글자 크기를 정한 만큼만 따라가요.',
};

const NO_RN_IMAGE = {
  selector: "ImportDeclaration[source.value='react-native'] > ImportSpecifier[imported.name='Image']",
  message: '사진은 design-system/Picture 로 그리세요. 그대로 쓰면 Android 에서 한 장마다 0.3초에 걸쳐 천천히 나타나요.',
};

const NO_RN_KEYBOARD_VIEW = {
  selector: "ImportDeclaration[source.value='react-native'] > ImportSpecifier[imported.name='KeyboardAvoidingView']",
  message: '글 칸이 있는 화면은 design-system/AboveKeyboard 로 감싸세요. 그대로 쓰면 Android 에서 자판이 내려간 뒤 아래가 비어요.',
};

const NO_RAW_SAFE_AREA = {
  selector: "ImportDeclaration[source.value='react-native-safe-area-context'] > ImportSpecifier[imported.name='SafeAreaView']",
  message: '화면의 맨 바깥은 design-system/SafeArea 로 감싸세요. 그대로 쓰면 Android 에서 머리말이 시계와 겹쳤다가 내려와요.',
};

const NO_RN_ALERT = {
  selector: "ImportDeclaration[source.value='react-native'] > ImportSpecifier[imported.name='Alert']",
  message: '알림창은 core/utils/alert 의 showAlert 로 띄우세요. 그대로 쓰면 Android 에서 뒤로 가기로 닫히지 않고 단추가 영어로 나와요.',
};

const NO_AWAIT_IN_BRANCH = {
  selector: 'ConditionalExpression > :matches(ObjectExpression, ArrayExpression) AwaitExpression',
  message: '배포용 빌드에서 값이 사라져요(Hermes 컴파일러의 버그, ADR-045). await 한 값을 먼저 변수에 담으세요.',
};

const NO_RAW_TRANSACTION = {
  selector: "ImportSpecifier[imported.name='runTransaction']",
  message: '트랜잭션은 core/utils/transact 로 하세요. 두 사람이 같은 순간에 누르면 늦은 쪽이 거절돼요.',
};

const NO_RAW_NOTIFICATIONS = {
  selector: ":matches(ImportDeclaration, ExportAllDeclaration, ExportNamedDeclaration)[source.value='expo-notifications']",
  message: '알림 부품은 core/notifications/expo 로 쓰세요. 그대로 쓰면 예전 앱이 남긴 등록을 비우기 전에 불려 푸시 토큰이 Expo 서버로 나가요.',
};

export default [
  ...filteredExpoConfig,

  {
    plugins: { 'simple-import-sort': simpleImportSort, 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'simple-import-sort/imports': 'warn',
      'simple-import-sort/exports': 'warn',
      'import/no-default-export': 'off',
      'import/order': 'off',
      'no-console': ['warn', { allow: ['warn', 'error'] }],

      'no-restricted-imports': ['error', {
        paths: [
          {
            name: 'firebase/firestore',
            importNames: ['onSnapshot'],
            message: 'onSnapshot 직접 사용 금지. core/firestore-hooks의 useFirestoreDoc/useFirestoreQuery를 사용하세요.',
          },
        ],
      }],

      'no-restricted-properties': ['error', {
        object: 'Constants',
        property: 'expoConfig',
        message: 'Constants.expoConfig 금지. process.env.EXPO_PUBLIC_* 를 직접 사용하세요.',
      }],

      'no-restricted-syntax': ['error', NO_HEX, NO_GET_DOCS, NO_RN_TEXT, NO_RN_IMAGE, NO_RN_ALERT, NO_RN_KEYBOARD_VIEW, NO_RAW_SAFE_AREA, NO_AWAIT_IN_BRANCH, NO_RAW_TRANSACTION, NO_RAW_NOTIFICATIONS],
    },
  },

  // design-system/ 전체는 HEX 직접 허용 (tokens.ts가 진실 소스)
  {
    files: ['design-system/**'],
    rules: { 'no-restricted-syntax': ['error', NO_RN_TEXT, NO_RN_IMAGE, NO_RN_KEYBOARD_VIEW, NO_RAW_SAFE_AREA, NO_RAW_NOTIFICATIONS] },
  },
  {
    files: ['design-system/Text.tsx', 'design-system/Picture.tsx', 'design-system/AboveKeyboard.tsx', 'design-system/SafeArea.tsx', 'core/utils/alert.ts', 'core/notifications/expo.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },

  // 연결과 계정 삭제에서는 거절이 곧 답이다(되돌릴 수 없음, 이미 이어짐). 다시 해 보지 않는다.
  {
    files: ['core/couple/**', 'core/auth/**', 'core/utils/transact.ts'],
    rules: { 'no-restricted-syntax': ['error', NO_HEX, NO_GET_DOCS, NO_RN_TEXT, NO_RN_ALERT, NO_AWAIT_IN_BRANCH, NO_RAW_NOTIFICATIONS] },
  },

  // core/**는 onSnapshot 직접 사용 허용 (wrapper 구현체)
  {
    files: ['core/**/*.ts', 'core/**/*.tsx'],
    rules: { 'no-restricted-imports': 'off' },
  },

  // features/*/index.ts는 onSnapshot 허용 (구독 함수 구현체)
  {
    files: ['features/*/index.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },

  // features Screen 파일들 — features 끼리 cross-import 금지 + Screen에서 onSnapshot 제한
  {
    files: ['features/**/*.tsx'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [
          {
            name: 'firebase/firestore',
            importNames: ['onSnapshot'],
            message: 'onSnapshot 직접 사용 금지. core/firestore-hooks를 사용하세요.',
          },
        ],
        patterns: [
          {
            group: ['@/features/*', 'features/*'],
            message: 'features 끼리 직접 import 금지. core/ 를 통해서만.',
          },
        ],
      }],
    },
  },

  // 테스트/목 파일: any 허용, onSnapshot 제한 해제, require() 허용 (jest.mock 패턴)
  {
    files: ['**/__tests__/**/*.ts', '**/*.test.ts', '**/*.test.tsx', '**/__mocks__/**/*.ts', 'test-utils/**'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      'no-restricted-imports': 'off',
      'no-restricted-syntax': ['error', NO_HEX],
      '@typescript-eslint/no-require-imports': 'off',
      'import/first': 'off',  // jest.mock() 호이스팅 패턴에서 import 순서 제약 완화
    },
  },

  // scripts/ 는 Node.js 환경
  {
    files: ['scripts/**/*.js'],
    languageOptions: { globals: { __dirname: 'readonly', __filename: 'readonly', require: 'readonly', module: 'writable', process: 'readonly' } },
    rules: { 'no-console': 'off', '@typescript-eslint/no-require-imports': 'off' },
  },

  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'android/**',
      'ios/**',
      '.expo/**',
      'functions/**',   // 독립 Node 패키지 — 자체 tsconfig/빌드 스코프. lib/ 컴파일 출력 포함.
      '.claude/**',     // Claude Code agent worktrees (로컬 전용, git 추적 제외)
      '**/*.mjs',       // Node.js 개발 스크립트 (setup_couple.mjs 등)
    ],
  },
];
