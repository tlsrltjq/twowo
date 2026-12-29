# 테스트 룰북 (TEST_STRATEGY)

> **체크 가능한 규칙 + 강제 매트릭스만** 둔다. 코드 예시·에뮬레이터 셋업·CI 디테일은 `docs/testing.md`.
> 결정 사유는 `docs/decisions.md` ADR-015. 충돌 시 이 룰북이 디테일 문서보다 우선.

## 강제 매트릭스 (단일 진실 소스)
**YES = 같은 커밋에 테스트 없으면 커밋 금지.**

| 모듈 | 단위 | 통합 | 컴포넌트 |
|------|:----:|:----:|:--------:|
| `core/couple/` (invite/join/disconnect) | YES | YES | - |
| `core/storage/` (업로드/삭제/cleanup) | YES | YES | - |
| `core/calendar/deleteEvent` | YES | YES | - |
| `core/calendar/*` (CRUD 나머지) | 권장 | - | - |
| `core/auth/` | 권장 | YES | - |
| `core/notifications/` | 권장 | - | - |
| `core/utils/*` (pure: date/validation/formatter) | YES | - | - |
| `core/firestore-hooks/` | 권장 | YES | - |
| `core/stores/` (Zustand) | 권장 | - | - |
| `features/*` 의 pure 함수 (checkLines 등) | YES | - | - |
| `features/*` 의 화면/상호작용 | - | - | 선택 |
| `design-system/` (시각 컴포넌트) | - | - | - |
| `app/(tabs)/*` 화면 | - | - | 선택 |

원칙: 데이터 꼬이면 복구 어려운 모듈 + 비즈니스 로직 pure 함수 = YES. UI 표현 = 강제 X(수동 점검).

### 단계적 엄격도 (experimental → active)
- registry `status: 'experimental'` 인 feature 의 `features/{name}/` 코드는 **단위 YES 만 적용, 통합·컴포넌트·BR 전수 매핑은 면제**(빠른 실험 우선). 단 pure 함수(checkLines 등) 단위 테스트와 핵심 BR 1~2개는 유지.
- `active` 승격(실험실에서 정식화) **조건**: 매트릭스 full 적용 + 해당 스펙 모든 BR↔테스트 매핑 표 완성.
- **예외 없음**: `core/*` 는 feature status 와 무관하게 항상 매트릭스 그대로. 완화는 `features/` 폴더 안 코드에만.

## 위치 / 명명
- 단위: 코드 옆 `<대상>.test.ts(x)`. 통합: `__tests__/integration/<flow>.test.ts`. Rules 검증: `security-rules.test.ts`.
- describe = 대상 이름 그대로. it = `'[BR-N] 동사 + 결과'` (예: `'[BR-4] 만료된 코드 거부'`).
  → AAA 양식·fixtures 추출 기준: **`testing.md` 양식**

## 작성 시점
- 새 모듈 동작 가능 = **같은 커밋에** 단위 테스트 최소 1개 (정상 케이스 + BR 매핑 핵심).
- 버그 수정 = 재현 회귀 테스트 1개 필수 (수정 전 실패 → 후 통과). 이름 `regression-*.test.ts` 또는 `describe('[regression] ...')`.
- TDD 강제 X. 단 통합 테스트는 기능 직후 (미루면 작성 부담 폭증).

## BR ↔ 테스트 매핑 (필수)
- 모든 스펙(`docs/specs/*.md`) 끝에 매핑 표. 새 BR-N 추가 시 같은 커밋에 표 한 줄 + 테스트. 빈 행 금지.
- 매핑 안 된 BR = 미검증. 단계 완료 기준 = 그 단계의 모든 BR 이 매핑 표에 등록됨.

## 모킹 / 에뮬레이터 (요약)
- 단위 = `__mocks__/firebase.ts` in-memory mock (자동 로딩). 실제 SDK처럼 끊긴 동안의 쓰기는 이어질 때까지 끝나지 않고, 트랜잭션은 끊기면 실패하며, 오류에는 `code`가 붙는다. 두 사람이 함께 쓸 때의 격리는 없으므로 통합으로 본다.
- 화면 = `test-utils/`. 첫 줄에 `import '../../test-utils/mocks';`를 두고 `test-utils/app.tsx`의 `seed`·`renderApp`·`setClock`·`failReads`·`setOnline` 등으로 두 사람의 앱을 꾸민다. 누를 때는 `tap`을 쓴다. 막아 둔 단추와, 자판이 떠 있을 때 바깥 스크롤이 가로채는 누름을 실제 휴대폰처럼 무시한다. 테스트 파일은 `app/` 안에 두지 않는다(Expo Router가 화면으로 올린다).
- 통합 = Firebase Local Emulator (`FIRESTORE_EMULATOR_HOST=localhost:8080`, `FIREBASE_STORAGE_EMULATOR_HOST=localhost:9199`). 각 테스트 후 컬렉션 비움. Security Rules 자동 적용. Firestore 에뮬레이터가 가끔 어긋난 바이트를 보내므로 실패하면 두 번까지 다시 돌리고 앞선 실패를 기록에 남긴다(`fixtures/retry.ts`). 다시 돌릴 때도 처음 상태가 되도록, 테스트가 바꾸는 상태와 서버에 붙는 연결은 `beforeAll`이 아니라 `beforeEach`나 테스트 안에서 만든다. 어긋난 답을 받은 연결은 SDK가 30~90초를 쉬게 해서, 이어 쓰면 다시 돌린 것도 시간을 넘긴다(`at-once.test.ts`). 조회 여러 개를 한꺼번에 보내는 테스트는 하나씩 묻게 한다(`erase-mine.test.ts`). 구독한 뒤에 쓰는 테스트는 서버와 맞춰 본 답을 받고 나서 쓴다. 에뮬레이터는 구독을 여는 순간에 저장된 것을 빠뜨리고도 다 보냈다고 답할 때가 있다(`two-account-lifecycle.test.ts`). 휴대폰의 파일을 다루는 부품과 `react-native`는 `fixtures/phone.ts`가 빈 것으로 대신한다.
  → 시드/연결 코드·명령어: **`testing.md` Firebase 모킹/에뮬레이터**

## 커버리지 / CI / 안 하는 것
- 커버리지 % **강제 안 함** (참고 출력만). YES 모듈이 80% 미만이면 누락 BR 신호 → 매핑 표 점검.
- CI(`.github/workflows/ci.yml`): tsc → eslint → jest(단위) → 에뮬레이터 통합. 실패 시 머지 차단.
- 시각 회귀·성능·변이 테스트 = **안 함** (`qa-checklist.md` 수동 대체).
- E2E는 **의무가 아니다**. 화면을 크게 바꾼 뒤 `.maestro/`의 흐름을 손으로 돌린다(`npm run e2e`, `docs/runbook.md` 11절). CI에는 넣지 않는다.
  → 분류별 디테일·package.json scripts·재검토 시점: **`testing.md`**
