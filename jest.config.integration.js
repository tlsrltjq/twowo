/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/__tests__/integration/**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/.claude/'],
  modulePathIgnorePatterns: ['<rootDir>/.claude/'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: { module: 'commonjs' } }],
    '^.+\\.mjs$': ['babel-jest', { presets: ['babel-preset-expo'] }],
  },
  transformIgnorePatterns: [
    'node_modules/(?!(@firebase/.*|firebase))',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
    '^core/(.*)$': '<rootDir>/core/$1',
    '^design-system/(.*)$': '<rootDir>/design-system/$1',
  },
  setupFilesAfterEnv: ['<rootDir>/__tests__/integration/fixtures/retry.ts', '<rootDir>/__tests__/integration/fixtures/phone.ts'],
  testTimeout: 30000,
  // 공유 Firestore 에뮬레이터에 대한 clearFirestore 경합 방지: 테스트 파일 직렬 실행
  maxWorkers: 1,
};
