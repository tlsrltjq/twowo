# 스펙: 실험실 + 설정 (5+6단계)

> 짝 문서: `tasks/stage-5.md`, `tasks/stage-6.md`, `architecture.md` (featureSettings, couples),
> `firestore.rules`, `decisions.md` ADR-003 (Feature Sandbox), ADR-006 (커플/그룹 분리).

## 개요
- **실험실 탭**: Feature Registry 에 등록된 실험 기능을 커플 단위로 ON/OFF.
- **설정 탭**: 커플 정보 / 프로필 / 로그아웃 / 커플 해제(30일 유예).
> 커플 해제와 개인 계정 탈퇴는 별개다. 현재 탈퇴 정책은 **로그인 계정·프로필·푸시 토큰 삭제, 공유 기록 보관**이다(2026-11-06 사용자 선택). 30일 자동 삭제는 현재 운영 기능이 아니다.

## 사용자 스토리
- **US-1**: 새로 만든 실험 기능을 실험실 탭에서 토글 켜면 즉시 메인 탭에 노출, 상대방 화면에도 동기화.
- **US-2**: 재미없으면 토글 OFF — 해당 기능 화면 진입 차단, 데이터는 보존.
- **US-3**: 설정에서 내 닉네임을 바꾸면 상대방 화면에도 즉시 반영.
- **US-4**: 커플 연결을 해제하면 양쪽의 기존 기록 접근이 차단된다. 새 연결로 기록이 자동 이전되지 않는다.
- **US-5**: 회원 탈퇴 시 계정 삭제 범위와 공유 기록 보관을 확인하고 비밀번호로 본인을 확인한다. 중간 실패 시 삭제를 마무리할 수 있다.

## 화면 흐름

- 설정 또는 커플 연결 화면 → 계정 관리·탈퇴.
- 커플 해제: 확인 → 해제 → 양쪽 커플 연결 화면.
- 회원 탈퇴: 보관 범위 안내 → 비밀번호 확인 → 연결 해제·프로필/토큰/초대 정리 → 로그인 계정 삭제 → 로그인 화면.
- 마지막 계정 삭제 실패: 계정 삭제 마무리 화면. 다음 로그인·재실행에도 이 화면으로 돌아오며 공유 기능은 사용할 수 없다.

## 와이어프레임 (화면별 레이아웃)
### 실험실 (`(tabs)/lab.tsx`)
```text
┌─ 실험실 ─────────────────────┐
│ experimental 기능 목록        │
│  · 기능명   (Switch ON/OFF)   │
│  · ON → [기능 화면으로]       │
│ 양쪽 동기화 (featureSettings) │
│ 빈:EmptyState                 │
└──────────────────────────────┘
```
### 설정 (`(tabs)/settings.tsx`)
```text
┌─ 설정 ───────────────────────┐
│ 커플 정보 (D+N, 상대 닉)      │
│ 내 프로필 [닉네임 수정]       │
│ 기능 관리 (토글 중복)         │
│ [로그아웃]                    │
│ ── 위험 영역 ──               │
│ [커플 연결 해제] (Button danger)│
│   1차 → 2차 확인 → 해제        │
└──────────────────────────────┘
```
### 해제 후 연결
해제한 쪽과 상대방 모두 커플 연결 화면으로 이동한다. 이전 기록은 보관하지만 접근을 차단하고 새 커플로 복사하지 않는다. 새 초대 코드로 다시 연결할 수 있다. 이전 기록을 복원하는 합의 절차는 미구현이다.

## 비즈니스 룰
### 실험실
- **BR-L1**: 실험실 목록은 `feature-registry/registry.ts` 의 `status: 'experimental'` 만 표시. `active` 는 항상 켜짐, `hidden` 은 표시 안 함.
- **BR-L2**: 토글 상태는 `featureSettings/{coupleId}_{featureId}` 문서로 저장. 기본값(문서 없음) = OFF.
- **BR-L3**: 토글 변경은 커플 양쪽에 실시간 동기화. 한쪽이 켰는데 다른 쪽이 안 보이는 상황 없음.
- **BR-L4**: `hidden` 상태로 바뀐 기능의 데이터는 그대로 보존. `deprecated` 도 마찬가지 — 코드 삭제만 별도 단계로.

### 설정
- **BR-S1**: 닉네임 수정 = `users/{uid}.displayName` 업데이트. 본인만 수정 가능 (`firestore.rules`).
- **BR-S2**: 로그아웃 = Firebase Auth signOut + Zustand store 초기화 + 캐시 정리. 사용자·커플 변경 시 사진과 진행 중 읽기 결과를 비운다. 이전 로그인 요청이 늦게 끝나도 새 계정의 상태·화면을 변경하지 않는다.

### 커플 해제 (위험 영역)

D1~D4는 현재 흐름이다. D5~D7은 비용과 정책 결정이 필요한 이전 계획이며 운영 완료로 보지 않는다.
- **BR-D1**: 해제 = `couples/{id}` 업데이트 — `status: 'disconnected'`, `disconnectedAt`, `disconnectedBy`. 문서 삭제 X.
- **BR-D2**: 해제 직후 양쪽 앱은 자동으로 "커플 연결 화면" 으로 전환 (`couples.status` 구독으로 감지).
- **BR-D3**: 기존 데이터는 삭제하지 않고 접근을 차단한다. 자동 삭제는 결제 계정 종료로 운영 미확인.
- **BR-D4**: 새 초대로 새 커플을 만들 수 있다. 이전 연결의 일방적 재활성화와 과거 데이터 자동 복원은 허용하지 않는다.
- **BR-D5 (계획·미검증)**: 30일 경과 후 Scheduled Function 이 일괄 정리 — `calendarEvents`, `photos`, `moodChecks`, `dateCandidates`, `voteSessions`, `bingoBoards`, `featureSettings`, `invitations` 의 해당 coupleId 문서 + Storage `couples/{coupleId}/` 폴더 전체.
- **BR-D6 (계획·미검증)**: D-3일에 양쪽에 로컬 알림 ("3일 후 데이터가 삭제됩니다").
- **BR-D7 (계획·미구현)**: "완전 삭제하기" 누르면 30일 유예 포기, 즉시 BR-D5 와 동일 처리.

### 회원 탈퇴

- **BR-A1**: 비밀번호 재인증과 ID 토큰 갱신을 먼저 완료한다. 그 전에는 커플·프로필을 변경하지 않는다. 서버는 최근 5분 내 재인증을 요구한다.
- **BR-A2**: 현재 연결 해제, 프로필 최소 표식으로 교체, 푸시 토큰·현재 초대 삭제를 하나의 트랜잭션으로 처리한다. 상대방 계정과 공유 사진·대화·일정은 삭제하지 않는다. 연결 없음·이미 해제·커플 문서 없음 상태에서도 처리할 수 있다.
- **BR-A3**: Firebase Auth 계정 삭제는 마지막에 한다. 실패하면 마무리 재시도 상태를 표시하고, 다음 로그인·재실행에서도 이어갈 수 있다. 이미 정리한 데이터는 재처리하지 않는다.
- **BR-A4**: 최소 탈퇴 표식은 `{id, coupleId:null, deletionRequestedAt}`만 남긴다. 이메일·닉네임·토큰은 포함하지 않는다. 기존 토큰은 공유 데이터에 접근하거나 프로필을 복원할 수 없다. 본인은 재시도용 표식만 읽을 수 있다. 예약 정리 코드도 탈퇴자가 포함된 공유 기록을 보존한다.
- **BR-A5**: 탈퇴 안내·이용약관·개인정보 안내는 계정 삭제와 공유 기록 보관을 구분한다. 공유 기록은 해제 후 양쪽 앱에서 접근 불가, 새 연결로 자동 이전하지 않는다. 자동 삭제 기한은 없으며 별도 삭제 문의 경로를 표시한다.

## Edge case
| 상황 | 동작 |
|------|------|
| 토글 ON 직후 네트워크 단절 | 오프라인 캐시 반영 → 복귀 시 동기화. 둘 다 동시 켜도 충돌 없음 |
| 한쪽이 토글 ON 직후 상대방이 OFF | last-write-wins. 토스트 안내 "방금 OO 가 OFF 했어요" |
| 해제 직후 상대방이 코드 새로 발급 시도 | 해제된 계정 참조를 정리한 뒤 새 코드 발급 가능 |
| 30일 유예 중 한쪽이 다른 사람과 새 커플 만들기 시도 | 해제된 연결 참조를 정리하고 새 연결 가능 |
| Scheduled Function 실행 실패 | 다음 자정 재시도. 무한 retry 방지를 위해 5회 후 알림 |
| Storage 폴더 일괄 삭제 도중 실패 | 부분 삭제된 채로 종료 → 다음 실행에서 잔여 정리 |

## API 시그니처 (TypeScript)
```ts
// core/features/
export function getRegistry(): AppFeature[]              // 정적 registry
export async function setFeatureEnabled(coupleId: string, featureId: string, enabled: boolean): Promise<void>
export function subscribeFeatureSettings(coupleId: string, cb: (settings: Record<string, boolean>) => void): () => void

// core/couple/
export async function updateProfile(uid: string, patch: { displayName?: string }): Promise<void>
export async function disconnectCouple(coupleId: string, byUid: string): Promise<void>
//   - 트랜잭션: status='disconnected', disconnectedAt=now, disconnectedBy=byUid
export async function purgeCoupleDataNow(coupleId: string): Promise<void>
//   - "완전 삭제하기" 직접 호출 또는 Scheduled Function 이 호출
```

## Scheduled Function (6단계, Firebase Blaze 플랜 필요)
```ts
// functions/scheduleCleanup.ts
export const cleanupExpiredCouples = onSchedule('every day 00:00', async () => {
  const cutoff = Date.now() - 30 * 86400 * 1000;
  const expired = await getDocs(query(
    couples, where('status', '==', 'disconnected'), where('disconnectedAt', '<', new Date(cutoff))
  ));
  for (const c of expired.docs) {
    await purgeCoupleDataNow(c.id);
  }
});
```
> Function 은 Admin SDK 사용 → Security Rules 우회 가능. 클라이언트 측 delete 금지는 그대로 유지.

## 다른 기능과의 연계
- **모든 feature 화면**: 진입 시 `subscribeFeatureSettings` 결과로 ON 인지 확인 후 렌더. OFF 이면 탭 자체에서 숨김.
- **홈 화면 (4단계)**: 해제된 커플은 홈 대신 재연결 대기 화면.
- **푸시 알림 (4단계)**: D-3일 알림은 로컬 알림 스케줄러로.

## 테스트 (Jest)
- `setFeatureEnabled`: 양쪽 클라이언트 구독에서 동일 시각 ±1초 내 갱신.
- `disconnectCouple` 이후 두 계정이 새 코드로 연결하고 과거 데이터 접근은 거부되는지 확인.
- `purgeCoupleDataNow`: Firestore + Storage 모두 비어지는지 (에뮬레이터).
- 권한: 멤버 아닌 사용자가 `disconnectCouple` 호출 → PERMISSION_DENIED.

## BR ↔ 테스트 매핑
| BR | 종류 | 위치 | 테스트 이름 |
|----|------|------|-------------|
| BR-L1 | 단위 | core/features/__tests__/getRegistry.test.ts | '[BR-L1] experimental 만 실험실 목록에 포함' |
| BR-L2 | 단위 | core/features/__tests__/setFeatureEnabled.test.ts | '[BR-L2] 문서 없으면 빈 객체 반환 — 모든 기능 OFF 기본값' |
| BR-L3 | 단위 | core/features/__tests__/setFeatureEnabled.test.ts | '[BR-L3] 저장된 featureSettings를 featureId→enabled 맵으로 반환' |
| BR-L4 | 통합 | __tests__/integration/feature-hidden-data.test.ts | '[BR-L4] hidden 전환 시 데이터 보존' *(2차 에뮬레이터 필요)* |
| BR-S1 | 통합 | __tests__/integration/security-rules.test.ts | '[BR-S1] 다른 사용자 닉네임 수정 → DENIED' |
| BR-S2 | 단위·화면 | core/auth/signOut.test.ts / core/auth/session.test.ts / core/photos/__tests__/sessionCache.test.ts / core/photos/__tests__/PhotoImage.test.tsx | 로그아웃 호출·늦은 계정 조회 무시·사진 캐시 및 화면 정리 |
| BR-D1 | 통합 | __tests__/integration/couple-real-flow.test.ts | 두 계정 연결 후 해제 |
| BR-D2 | 실기기 대체 | tasks/current.md | 두 시뮬레이터에서 양쪽 연결 화면 전환 확인 |
| BR-D3 | 통합 | __tests__/integration/couple-privacy-flow.test.ts | 해제된 연결 데이터 접근 거부 |
| BR-D4 | 통합 | __tests__/integration/couple-real-flow.test.ts | 해제 후 새 초대로 재연결 |
| BR-D5 | 통합 | __tests__/integration/purge-couple.test.ts | '[BR-D5] purgeCoupleDataNow 후 컬렉션/Storage 비어있음' |
| BR-D6 | 단위 | core/notifications/scheduleDelete.test.ts | '[BR-D6] D-3 로컬 알림 예약' |
| BR-D7 | 단위 | core/couple/purgeCoupleDataNow.test.ts | '[BR-D7] 즉시 삭제 시 BR-D5 와 동일 결과' |

| BR-A1 | 단위·화면·통합 | core/auth/deleteAccount.test.ts / app/__tests__/DangerZone.test.tsx / __tests__/integration/account-deletion-auth.test.ts | 틀린 비밀번호의 무변경·최근 재인증 검사·정상 Auth 탈퇴 |
| BR-A2 | 통합 | __tests__/integration/account-deletion.test.ts | 정리 원자성·개인 정보 제거·공유 기록 보존·다른 사람 탈퇴 금지 |
| BR-A3 | 단위·화면·통합 | core/auth/deleteAccount.test.ts / app/__tests__/DangerZone.test.tsx / __tests__/integration/account-deletion.test.ts | 마지막 단계 실패 안내·재실행 후 멱등 재시도 |
| BR-A4 | 통합 | __tests__/integration/account-deletion.test.ts / storage-rules.test.ts | 기존 토큰의 데이터 접근·프로필 복원 차단 |
| BR-A5 | 화면 | app/__tests__/DangerZone.test.tsx | 공유 기록 보관 및 마무리 화면 안내 |

| BR-D3 | 통합 | __tests__/integration/couple-privacy-flow.test.ts | 14개 기록 종류에서 해제·새 연결 후 본인·전 상대·새 상대의 읽기/목록/수정/삭제 차단 |

## 화면 설계 (2026-12-28 확정)

> 2026-12-28에 화면별로 확정한 설계다. **상태: 미구현.** 구현하면서 위의 화면 흐름·와이어프레임·BR과 매핑 표를 이 설계에 맞추고 이 줄의 상태를 바꾼다. 위 내용과 다르면 이 절이 앞선다. 공통 원칙·크기·데이터 변경 모음은 [화면 개편](./redesign.md)에 있다.

### 설정

바꿀 점:

- 맨 위에 내 프로필 카드(사진, 이름, 이메일). 누르면 프로필 고치기.
- 묶음을 "우리 · 화면 · 알림 · 계정"으로 다시 나눕니다.
- 우리: 사귄 날, 커버 사진, 쓰는 기능.
- 화면: 포인트 색(고른 색의 이름 표시), 화면 모드(기기 설정 따라가기·밝게·어둡게).
- 알림: 일정 알림과 오늘 할 것 알림을 따로 켜고 시각을 정합니다.
- 계정: 비밀번호 바꾸기, 로그아웃, 앱 정보.
- 연결 끊기와 계정 삭제는 맨 아래에 작은 글씨로 둡니다. 빨간 묶음을 따로 만들지 않습니다.
- "쓰는 기능"이 실험실 탭을 대신합니다. 기능마다 한 줄 설명과 스위치. "지우에게도 함께 적용돼요"를 위에 적습니다.

상태별 모습:

| 상태 | 모습 |
| --- | --- |
| 알림 권한이 꺼져 있음 | 알림 묶음 위에 "기기 설정에서 알림이 꺼져 있어요"와 설정 열기 |
| 기능을 끔 | 그 기능이 오늘 탭과 우리 탭에서 빠짐. 기록은 지워지지 않음을 스위치 아래에 한 줄 |
| 상대가 기능을 바꿈 | 다음에 들어왔을 때 바뀐 상태로 보임. 따로 알리지 않습니다 |
| 저장 실패 | 스위치를 원래대로 돌리고 "저장하지 못했어요" |
