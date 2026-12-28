# 스펙: 인증 + 커플 연결 (1단계)

> 짝 문서: `tasks/stage-1.md` (작업 항목), `docs/architecture.md` (데이터 모델),
> `firestore.rules` (권한), `docs/decisions.md` ADR-007 (invitations 분리).

## 개요
사용자가 Firebase Auth 로 로그인하고, 두 사람을 하나의 `coupleId` 로 연결하는 단계.
연결되지 않은 사용자는 메인 앱에 진입하지 못한다.

## 사용자 스토리
- **US-1**: 처음 가입한 A는 **이메일로** 로그인하고, 6자리 초대 코드를 발급받아 B에게 공유한다. (구글 로그인은 **2차** — ADR-018. 구글을 넣으면 Apple 로그인 의무가 동반되므로 1차에서는 제외)
- **US-2**: B는 같은 방식으로 로그인한 뒤 코드를 입력하면 즉시 메인 화면에 진입한다.
- **US-3**: 이미 연결된 사용자는 다음 실행 시 로그인 화면을 건너뛰고 메인으로 간다.
- **US-4**: 잘못된 코드/만료된 코드를 입력하면 명확한 에러 메시지를 본다.

## 화면 흐름
```
앱 실행
  ├── Auth 미인증     → 로그인 화면 (이메일 / 구글)
  └── Auth 인증됨
        ├── users/{uid}.coupleId 있음   → 메인 (탭 화면)
        └── coupleId 없음                → 커플 연결 화면
                                            ├── [코드 생성] → 코드 표시 + 공유
                                            └── [코드 입력] → 검증 → 연결 완료
```

## 와이어프레임 (화면별 레이아웃)
### 로그인 (`(auth)/login.tsx`)
```text
┌─ 둘다좋아 ───────────────────┐
│  [이메일]       (TextField)   │
│  [비밀번호]     (TextField sec)│
│  [로그인]       (Button pri)  │
│  회원가입 → signup            │
│  오류 = 필드 하단 + Toast     │
└──────────────────────────────┘
```
> Google 로그인은 **2차** (ADR-018). 1차 MVP는 이메일 전용.
### 커플 연결 (`(auth)/couple-connect.tsx`)
```text
┌─ 커플 연결 ──────────────────┐
│ [내 코드 만들기] (Button pri) │
│   → 코드 "ABC123" 크게 + 복사 │
│      만료 D-1 표시            │
│ ──────  또는  ──────          │
│ [코드 입력]     (TextField)   │
│ [연결하기]      (Button pri)  │
│ 오류: 만료/없음/본인/이미연결  │
│   → 필드 하단 메시지(BR-4~7)  │
│ 로딩 = Button loading         │
└──────────────────────────────┘
```
- 코드 표시 후 공유 시트(Share). 연결 성공 → 햅틱 success → `/(tabs)` replace.

## 비즈니스 룰
- **BR-0**: 코드 발급 전 본인 `coupleId` 가 반드시 존재해야 한다. 최초 발급자는 `ensureCouple(uid)` 로 `couples/{id}`(`memberIds:[uid]`, `status:'active'`) 생성 + `users/{uid}.coupleId` 설정을 **먼저** 끝낸다. 이유: `firestore.rules` 의 invitations create 규칙이 `request.resource.data.coupleId == myCoupleId()` 를 요구하므로, coupleId 가 null 인 상태에서는 코드 발급 자체가 거부된다 (ADR-016-3 의 생성 순서와 연계).
- **BR-1**: `users/{uid}` 문서는 로그인 직후 무조건 존재 (없으면 자동 생성, `coupleId: null`).
- **BR-2**: 초대 코드는 6자리 영숫자(`A-Z0-9` 중 대문자만, 가독성 위해 `0OI1` 제외).
- **BR-3**: 재발급은 `users.activeInviteCode`로 이전 문서를 읽고, 이전 코드 삭제·새 코드 생성·현재 코드 포인터 갱신을 하나의 트랜잭션으로 처리한다. 서버는 발급자의 현재 코드만 합류에 허용한다.
- **BR-4**: 초대 코드 TTL = 24시간 (`expiresAt = createdAt + 24h`). 만료된 코드 입력 시 거부.
- **BR-5**: 합류 트랜잭션은 ① 멤버 추가, ② 가입자 `coupleId` 설정, ③ 초대 `usedBy` 표시를 원자적으로 처리한다. 서버가 현재 초대·발급자·대상 커플·미사용·서버 시각 기준 만료·가입자의 미연결 상태를 검증한다. 내부 커플 ID만 아는 직접 요청은 거부한다. 사용된 초대 삭제는 커밋 후 수행하며 삭제 실패가 연결 성공을 취소하지 않는다.
- **BR-6**: 본인이 만든 코드를 본인이 입력하는 시도는 거부 (`createdBy == auth.uid` 이면 에러).
- **BR-7**: 이미 다른 커플에 연결된 사용자(`coupleId != null`)가 새 코드를 입력하는 시도는 거부. 활성 연결의 사용자 참조만 지우는 직접 요청도 서버에서 거부한다.
- **BR-8**: 커플 정원은 2명. memberIds.size == 2 인 커플에는 더 추가 불가.

- **BR-9**: 관리자만 `users.accessDisabled`를 변경할 수 있다. 값이 true이면 기존 인증 토큰이 남아 있어도 Firestore·Storage 접근과 해당 계정의 초대 사용을 거부한다. 일반 사용자는 가입·프로필 수정·연결 과정에서 이 필드를 추가·변경·삭제할 수 없다.

- **BR-10**: 로그인·재실행에서 활성 멤버가 2명인 커플만 메인으로 이동한다. 단독 초대 대기는 연결 화면에 머무른다.
- **BR-11**: 두 사람이 모두 초대를 만든 경우 단독 발급자는 내 초대를 취소한 뒤 상대방 코드로 연결할 수 있다. 취소는 초대 삭제·대기 커플 해제·사용자 참조 정리를 원자적으로 처리하며 이미 두 명이 된 커플은 취소로 해제하지 않는다.
- **BR-12**: 서버에 묻지 못하면(인터넷 없음, 3초 넘게 응답 없음) 이 기기가 마지막으로 확인한 연결로 들어가고, 인터넷이 돌아오면 다시 확인해 바로잡는다. 기억한 연결이 없으면 연결 화면으로 보내지 않고 "인터넷에 연결되면 바로 열게요"로 기다린다. 서버가 거절한 계정에는 쓰지 않는다. 기억은 계정별로 기기에만 두며 연결이 끊기면 지운다.

## Edge case
| 상황 | 동작 |
|------|------|
| 네트워크 단절 중 코드 입력 | 트랜잭션 실패 → "다시 시도" 안내, 부분 적용 없음 |
| 24h 지난 코드 입력 | "만료된 코드입니다" 에러 + 발급자에게 새 코드 요청 안내 |
| 코드 자체가 존재하지 않음 | "잘못된 코드입니다" 에러 (오타 가능성 명시) |
| Firebase Auth 로그아웃 후 재로그인 | `users/{uid}.coupleId` 가 있으면 자동 메인 진입 |
| 구글 로그인 취소 | (2차, ADR-018 미구현) |
| 동일 이메일로 다른 기기에서 동시 로그인 | Auth 가 처리, 우리는 추가 처리 없음 |
| 인터넷 없이 앱을 켬 | BR-12. 마지막으로 확인한 연결로 메인 진입, 위쪽 띠로 오프라인 표시 |
| 앱 강제 종료 후 재실행 | `auth.onAuthStateChanged` + `users/{uid}` 한 번에 조회 후 분기 |

## API 시그니처 (TypeScript)
```ts
// core/auth/
export async function signInWithEmail(email: string, password: string): Promise<User>
export async function signUpWithEmail(email: string, password: string, displayName: string): Promise<User>
export async function signInWithGoogle(): Promise<User>   // 2차 (ADR-018) — 1차 MVP 미구현
export async function signOut(): Promise<void>
export function subscribeAuthState(cb: (user: User | null) => void): () => void

// core/couple/
export async function ensureUserDoc(uid: string, displayName: string): Promise<void>
export async function ensureCouple(uid: string): Promise<{ coupleId: string }>
//   - BR-0: couples 문서 없으면 생성(memberIds:[uid], status:'active') + users.coupleId 설정. 이미 있으면 그대로 반환.
export async function createInvite(uid: string): Promise<{ code: string; expiresAt: Date; coupleId: string }>
export async function joinByCode(uid: string, code: string): Promise<{ coupleId: string }>
//   - 트랜잭션 실패 시 throws JoinError({ reason: 'expired' | 'not_found' | 'self' | 'already_joined' | 'couple_full' })
export function subscribeCouple(coupleId: string, cb: (couple: Couple) => void): () => void
```
> 모든 함수 시그니처는 `any` 금지. 에러는 명시적 union 타입으로.

## Firestore 쓰기 패턴

구현 기준은 `core/couple/index.ts`의 `createInvite`·`joinByCode`이다.

1. 발급자는 `ensureCouple`로 본인 연결을 확보한다.
2. `createInvite`는 사용자와 커플을 읽어 단독 활성 멤버인지 확인한다. 이전 코드가 남아 있으면 삭제하고, 새 초대와 `activeInviteCode`를 같은 트랜잭션에 기록한다.
3. `joinByCode`는 초대·사용자·커플을 읽은 뒤 멤버 추가·사용자 연결·초대 사용 표시를 같은 트랜잭션에 기록한다.
4. Security Rules는 발급자의 현재 초대를 찾아 `get`의 미사용 상태와 `getAfter`의 가입자 사용 표시를 비교한다. 초대 업데이트도 반대로 커플·사용자의 합류 완료를 확인한다. 초대만 사용 처리하거나 멤버만 추가할 수 없다.
5. 초대 삭제는 커밋 이후 정리 작업이다. 사용 표시는 지우기 전에도 재사용을 막는다.

## 다른 기능과의 연계
- **2단계 이후 전부**: 모든 coupleId 기반 쿼리는 `core/couple/getCoupleId()` 한 곳에서 가져옴.
- **6단계 (커플 해제)**: 같은 `couples` 문서의 `status: 'disconnected'` 로 전환. 계정의 이전 연결 참조는 다음 연결 시 정리하고 새 초대로 연결한다. 기존 기록 자동 복원은 미구현.
- **8단계 (공개 출시)**: Google 로그인 제공 시 **Sign in with Apple 의무 추가**(ADR-017-2). 인앱 **계정 삭제**(해제와 별개, Cloud Function purge)도 8단계. 신규 BR/매핑은 그때 보강.
- **홈 화면**: 로그인 직후 BR-1 의 `ensureUserDoc` 이 끝난 뒤에만 진입.

## 테스트 (Jest)
- `createInvite`: 남아 있는 기존 코드만 트랜잭션에서 무효화하고 새 코드 발급.
- `joinByCode`: 정상 / 만료 / 본인 코드 / 이미 가입 / 정원 초과 5가지 시나리오.
- Firebase 에뮬레이터 권장 (`firebase emulators:start --only firestore`).

## BR ↔ 테스트 매핑
| BR | 종류 | 위치 | 테스트 이름 |
|----|------|------|-------------|
| BR-1 | 단위 | core/couple/ensureUserDoc.test.ts | '[BR-1] 로그인 직후 users 문서 자동 생성, coupleId=null' |
| BR-2 | 단위 | core/couple/generateCode.test.ts | '[BR-2] 6자리 영숫자(가독성 제외 문자 없음)' |
| BR-3 | 통합 | __tests__/integration/couple-invite-flow.test.ts | '[BR-3] 코드 재발급 시 이전 invitations 무효화' |
| BR-4 | 단위 + 통합 | core/couple/joinByCode.test.ts | '[BR-4] 24h 지난 코드 입력 → JoinError(expired)' |
| BR-5 | 통합 | __tests__/integration/couple-join-flow.test.ts | '[BR-5] join 트랜잭션 3단계 모두 성공/모두 실패' |
| BR-6 | 단위 | core/couple/joinByCode.test.ts | '[BR-6] 본인이 만든 코드 본인 입력 시 JoinError(self)' |
| BR-7 | 단위 | core/couple/joinByCode.test.ts | '[BR-7] 이미 coupleId 있는 사용자 거부 → JoinError(already_joined)' |
| BR-8 | 단위 | core/couple/joinByCode.test.ts | '[BR-8] memberIds.size==2 시 JoinError(couple_full)' |
| 권한 | 통합 | __tests__/integration/security-rules.test.ts | '비멤버가 couples 문서 get → PERMISSION_DENIED' |
| BR-3~8 서버 검증 | 통합 | __tests__/integration/regression-invite-authorization.test.ts | 초대 없는 합류, 만료·사용·재발급·발급자·대상 위조, 부분 쓰기, 동시 합류, 정상 연결 검증 |
| BR-9 | 통합 | __tests__/integration/regression-invite-authorization.test.ts / storage-rules.test.ts | 기존 인증 상태에서 접근 차단·보호 필드 변경 거부·정상 상대방 접근 유지 |
| BR-10/11 | 단위·통합 | core/couple/pendingInvite.test.ts / __tests__/integration/couple-real-flow.test.ts | 대기 상태 재진입·두 사람 모두 초대 후 취소/합류·완료된 커플 취소 거부 |
| BR-12 | 단위 | core/auth/session.test.ts | '[regression] [BR-12] 인터넷 없이 켜기' |

## 화면 설계 (2026-12-28 확정)

> 2026-12-28에 화면별로 확정한 설계다. **상태: 미구현.** 구현하면서 위의 화면 흐름·와이어프레임·BR과 매핑 표를 이 설계에 맞추고 이 줄의 상태를 바꾼다. 위 내용과 다르면 이 절이 앞선다. 공통 원칙·크기·데이터 변경 모음은 [화면 개편](./redesign.md)에 있다.

### 시작 흐름

지금은 로그인 → 회원가입(이름·이메일·비밀번호) → 커플 연결 → 홈입니다. 사귄 날, 프로필 사진, 커버 사진, 약관 동의를 묻는 단계가 없습니다.

새 흐름은 다섯 단계이고, 위쪽에 진행 막대를 둡니다.

| 단계 | 받는 것 | 건너뛰기 |
| --- | --- | --- |
| 1. 가입 | 이메일, 비밀번호, 약관 동의 | 불가 |
| 2. 프로필 | 이름, 프로필 사진 | 사진만 가능 |
| 3. 커플 연결 | 초대 코드 만들기 또는 받은 코드 입력 | 불가 |
| 4. 사귄 날 | 날짜 | 가능(연결한 날부터 셈) |
| 5. 커버 사진 | 사진 한 장 | 가능 |

- 4·5단계는 둘 중 한 사람만 하면 됩니다. 상대가 먼저 정했으면 그 값을 보여 주고 "맞아요"만 받습니다.
- 중간에 앱을 닫아도 마친 단계부터 이어집니다.
- 알림 권한은 이 흐름에서 묻지 않습니다. 일정 알림을 처음 켤 때처럼 필요한 순간에, 무엇을 알려 주는지 한 줄로 설명한 뒤 묻습니다. 지금은 가입·로그인 직후 설명 없이 시스템 창이 뜹니다. 원격 푸시가 동작하지 않아 실제로 오는 것은 기기 알림(일정, 오늘 할 것)뿐이므로 설명도 그 범위로만 씁니다.

### 로그인과 가입

바꿀 점:

- 첫 화면은 "시작하기"(가입)와 "이미 계정이 있어요"(로그인) 둘만 둡니다.
- 가입은 이메일과 비밀번호만 받고, 이름은 다음 단계로 넘깁니다.
- 비밀번호 칸에 보기 버튼을 두고, 조건은 칸 아래에 "6자 이상"으로 미리 보여 줍니다.
- 약관과 개인정보 처리방침 동의를 받습니다. "모두 동의" 한 줄이고, 펼치면 각각을 읽을 수 있습니다.
- 로그인 화면에 "비밀번호를 잊었어요"를 둡니다. 이메일을 넣으면 재설정 메일을 보냅니다.
- 문구를 "~요" 말투로 맞춥니다.

상태별 모습:

| 상태 | 모습 |
| --- | --- |
| 이메일 형식이 틀림 | 칸 아래 "이메일 주소를 다시 확인해 주세요" |
| 이미 가입한 이메일 | "이미 가입한 이메일이에요"와 로그인으로 가기 |
| 로그인 실패 | "이메일이나 비밀번호가 맞지 않아요". 어느 쪽인지는 알려 주지 않습니다 |
| 시도가 너무 많음 | "잠시 뒤에 다시 해 주세요" |
| 재설정 메일 보냄 | "메일을 보냈어요. 메일함을 확인해 주세요". 가입 여부와 무관하게 같은 문구 |
| 인터넷 끊김 | 버튼을 흐리게 두고 "인터넷 연결을 확인해 주세요" |

### 커플 연결

바꿀 점:

- 처음에는 "코드 만들기"와 "받은 코드가 있어요" 둘 중 하나를 고릅니다.
- 코드 화면: 코드를 크게(34), 그 아래 남은 시간. 분 단위로 갱신합니다.
- "복사"와 "보내기" 버튼을 나란히 둡니다.
- 유효한 코드가 있으면 다시 들어와도 그 코드를 보여 줍니다.
- 오른쪽 위 메뉴에 로그아웃과 계정 삭제.
- 코드 입력은 6칸으로 나누고, 붙여 넣으면 한 번에 채워집니다. 여섯 자가 차면 바로 확인합니다.

상태별 모습:

| 상태 | 모습 |
| --- | --- |
| 코드 만드는 중 | 코드 자리에 회색 막대 |
| 기다리는 중 | "상대가 코드를 넣으면 자동으로 넘어가요" |
| 1시간 미만 남음 | 남은 시간을 코랄로 |
| 만료됨 | 코드를 흐리게, "코드가 만료됐어요"와 새 코드 만들기 |
| 잘못된 코드 | 칸을 비우고 "코드를 다시 확인해 주세요" |
| 내가 만든 코드 | "내가 만든 코드예요. 상대가 넣어야 해요" |
| 연결됨 | 두 프로필이 나란히 나오고 다음 단계로 |

### 연결 끊기와 계정 삭제

바꿀 점:

- 두 화면으로 나눕니다.
- 연결 끊기: 무슨 일이 생기는지 네 줄로 먼저 보여 줍니다. 확인은 상대 이름을 적는 것으로 받습니다. 이름을 다 적어야 버튼이 켜집니다.
- 끊긴 뒤에는 둘 다 "연결이 끊겼어요" 화면을 봅니다. 끊은 사람에게는 "되돌리기", 상대에게는 "지우가 연결을 끊었어요"와 로그아웃.
- 계정 삭제: 지워지는 것과 남는 것을 나눠 보여 주고, 비밀번호를 다시 받습니다.
- 안내와 약관 문구를 실제 동작과 맞춥니다.

상태별 모습:

| 상태 | 모습 |
| --- | --- |
| 이름을 덜 적음 | 버튼이 흐림 |
| 끊는 중 | 버튼에 진행 표시, 뒤로 가기 잠금 |
| 끊김(끊은 사람) | "연결을 끊었어요", 되돌리기, 새 코드로 다른 연결 시작 |
| 끊김(상대) | "지우가 연결을 끊었어요", 로그아웃, 계정 삭제 |
| 되돌림 | 두 사람 모두 원래 화면으로 |
| 비밀번호가 틀림 | "비밀번호가 맞지 않아요" |
| 삭제 실패 | "지우지 못했어요. 다시 해 주세요". 일부만 지워진 상태로 두지 않습니다 |

데이터 영향: 계정 삭제는 지울 범위를 먼저 정해야 구현할 수 있습니다. Cloud Functions가 동작하지 않아 지금은 앱에서 직접 지워야 하고, 규칙도 고쳐야 합니다.
