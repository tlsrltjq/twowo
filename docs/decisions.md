# 기술 결정 기록 (ADR)

## ADR-001: Expo 선택 (SwiftUI 대신)
- **결정**: Expo (React Native) + TypeScript
- **이유**: 코딩은 Claude Code가 담당 → AI가 React/TypeScript를 SwiftUI보다 훨씬 잘 생성함. Xcode 환경 없이도 테스트 가능. Firebase 연동 문서 풍부.
- **트레이드오프**: 네이티브 성능 약간 낮음 (체감 차이 없음)

## ADR-002: Firebase 선택 (CloudKit 대신)
- **결정**: Firebase Firestore + Firebase Auth + Firebase Storage
- **이유**: 실시간 동기화 구현이 CloudKit보다 단순. 레퍼런스 문서 많음. 향후 Android 확장 시 그대로 사용 가능.
- **트레이드오프**: Apple 생태계 최적화는 CloudKit이 더 좋음

## ADR-003: Feature Sandbox 구조
- **결정**: 모든 실험 기능은 Feature Registry에 등록, status로 ON/OFF 관리
- **이유**: 100개+ 아이디어를 안전하게 테스트. 재미없는 기능은 코드 삭제 없이 hidden 처리.
- **규칙**: feature끼리 직접 참조 금지, core를 통해서만

## ADR-004: Zustand 선택 (Redux 대신)
- **결정**: Zustand
- **이유**: 소규모 프로젝트에 Redux는 과함. Zustand는 보일러플레이트 적고 Claude Code가 오류 없이 생성함.

## ADR-005: EAS Build → TestFlight → (8단계) App Store 공개 출시
- **결정**: EAS Build. 1차는 TestFlight 내부 검증(7단계), 이후 **App Store 공개 출시**(8단계, ADR-017).
- **이유**: 개발/둘만 검증은 TestFlight가 가장 간단. "잘 되면 공개 런칭" 목표가 생겨 공개 배포를 8단계로 분리.
- **갱신(2026-06-01)**: 초기엔 "둘만 설치"였으나 공개 출시로 확장. 공개 시 Apple 심사 요건은 `tasks/stage-8.md` + ADR-017.

## ADR-006: 2인 커플 기능과 다인 그룹 기능 분리
- **결정**: 커플(2인) 기능과 그룹(3인+) 기능을 완전히 분리된 데이터 모델로 운영
- **이유**: 둘다좋아, 오늘의 컨디션 등 핵심 기능이 2인 전제로 설계됨. 다인 지원을 위해 기존 구조를 바꾸면 불필요한 복잡도 증가.
- **규칙**:
  - 커플 기능: 기존 coupleId 기반, memberIds[2] 고정, 지금 계획 그대로
  - 그룹 기능: 나중에 Feature Registry에 experimental로 별도 추가 (groupId, memberIds[])
  - 두 모델은 서로 참조하지 않음
- **그룹 기능 후보** (배포 후 실험 예정): 공유 앨범, 그룹 캘린더, 여행 플래너, 더치페이 계산
- **트레이드오프**: 코드 중복 일부 발생할 수 있으나, 커플 앱 정체성과 기존 기능 안정성 유지가 더 중요


## ADR-007: 초대 코드를 별도 컬렉션(invitations)으로 분리
- **결정**: 초대 코드는 `couples` 문서 안 필드 대신 `invitations/{inviteCode}` 별도 컬렉션에 저장.
- **이유**: Firestore Security Rules는 query 조건을 직접 검증할 수 없어, 멤버가 아닌 사용자에게 `couples` list 권한을 안전하게 줄 수 없음. 코드를 별도 컬렉션의 문서 ID 로 만들면 인증된 사용자가 `get`만으로 안전하게 coupleId 를 받아올 수 있음.
- **join 흐름**:
  1. A가 invitations/{code} 생성 (createdBy=A, coupleId=A의 coupleId, expiresAt=+24h)
  2. B가 코드 입력 → invitations/{code} get → coupleId 획득
  3. B 트랜잭션: couples/{coupleId}.memberIds 에 B 추가 + invitations/{code} 삭제
- **트레이드오프**: 컬렉션 1개 추가. 대신 보안 규칙이 간단해지고 brute-force 방지(`list: false`) 가능.

## ADR-008: Firestore/Storage Security Rules 1단계 필수 포함
- **결정**: 1단계(인증+커플 연결) 완료 기준에 `firestore.rules` 및 `storage.rules` 배포 포함.
- **이유**: coupleId 기반 격리는 클라이언트 컨벤션이 아니라 서버측 규칙으로 강제되어야 함. 둘만 쓰는 앱이라도 토큰만 알면 임의 데이터 접근이 가능한 상태로 두지 않음.
- **규칙**: 새 컬렉션 추가 시 반드시 `firestore.rules`에 매칭 블록 추가 (없으면 마지막 `match /{document=**}`가 차단).


## ADR-009: 타임존은 Asia/Seoul 고정
- **결정**: 앱 내 모든 "날짜 키" 와 "당일 판정" 은 Asia/Seoul(KST) 기준.
- **이유**: `moodChecks` 문서 ID 가 `{coupleId}_{userId}_{YYYY-MM-DD}` 형식인데, 클라이언트 로컬 타임존을 그대로 쓰면 자정 직후 입력 시 다른 날짜로 저장되어 "당일 1회" 제약이 깨짐. 빙고 일자/캘린더 날짜 점 표시도 같은 문제.
- **구현**:
  - `core/utils/date.ts` 에 `getTodayKST(): string` (YYYY-MM-DD), `nowKST(): Date` 유틸 작성
  - Firestore `Timestamp` 는 UTC 그대로 저장하되, **사용자에게 보여주는 날짜/문서 ID 생성** 은 위 유틸 통해서만
  - 클라이언트 시계가 KST 가 아닌 경우(여행 등) 에도 동일하게 KST 기준 — 둘이 같은 "오늘" 을 공유하기 위함
- **트레이드오프**: 해외에서 둘이 떨어져 있으면 KST 자정 기준으로 동작 → 두 사람의 "오늘" 이 한국 시간이라는 약속이 깔림.


## ADR-010: 1차 릴리즈는 라이트 모드 전용 (ADR-033이 대신함)
- **결정**: 다크모드 미지원으로 시작. 단 모든 색상은 토큰(`design-system/tokens.ts`)으로만 사용.
- **이유**: 둘만 쓰는 앱, 초기 출시 부담 감소. 토큰 구조만 유지하면 다크 토큰 추가는 추후 1~2일 작업.
- **재검토 시점**: 출시 후 1개월.

## ADR-011: 폰트는 Pretendard
- **결정**: 한글/영문 모두 Pretendard 4종(Regular/Medium/SemiBold/Bold) 사용.
- **이유**: 한글 가독성 우수, 무료 OFL, RN 에 임베드 쉽고 용량 적음.
- **대안**: 시스템 폰트(Apple SD Gothic Neo) — Android 일관성 떨어짐. Noto Sans KR — 자간 부담.

## ADR-012: 폼 처리는 react-hook-form + zod
- **결정**: 모든 폼 입력은 RHF, 유효성 검증은 zod 스키마.
- **이유**: 비제어 컴포넌트로 리렌더 최소화, 스키마 단일 진실 소스로 비즈니스 룰(BR-*)을 한 곳에서 강제 가능. RN 호환성 좋음.
- **규칙**: 도메인별 스키마는 `core/{도메인}/schema.ts` 에 둠.

## ADR-013: 아이콘은 lucide-react-native
- **결정**: 아이콘 라이브러리 = `lucide-react-native`.
- **이유**: 톤 일관성, 트리쉐이킹 잘 됨, 디자인 시스템 표(`design-system.md`)에 매핑 깔끔. `@expo/vector-icons` 는 패밀리 혼재.
- **트레이드오프**: 일부 한국적 아이콘 부족 — 그런 경우만 SVG 직접 추가.

## ADR-014: 데이터 페칭은 Firestore 직접 구독 (React Query 미사용)
- **결정**: Firestore `onSnapshot` 을 자체 훅으로 감싸 사용(지금은 `core/firestore-hooks/`의 `listenQuery`·`listenDoc`·`useLive`·`usePages`). React Query/TanStack Query/SWR 도입 안 함.
- **이유**: 실시간 동기화가 핵심이라 캐시 무효화 전략이 React Query 와 충돌. 컬렉션 수가 적어 자체 훅으로 충분. 의존성 줄임.
- **재검토 시점**: 컬렉션 20개 넘어가거나, 복잡한 쿼리 조합이 필요해질 때.


## ADR-015: 테스트 전략 — 단위 + 통합 + 수동 E2E
- **결정**: 자동 테스트는 Jest 단위(mock) + Jest 통합(Firebase 에뮬레이터) 2계층. E2E 자동화(Detox/Maestro) 안 함. 대신 수동 체크리스트(`docs/qa-checklist.md`)로 대체.
- **이유**:
  - 둘만 쓰는 앱 → 자동 E2E 셋업/유지 비용이 효익을 초과.
  - 핵심 위험(데이터 무결성, Security Rules, 트랜잭션)은 통합 테스트로 충분히 커버 가능.
  - UI 시각 검증은 매 빌드마다 수동 점검 1회로 사람이 보는 게 더 정확.
- **강제 매트릭스**: `docs/testing.md` 의 표 참조 (`core/*` 데이터 모듈 YES, UI 강제 X).
- **보충(2026-12-29)**: 로컬 에뮬레이터와 가짜 계정이 생겨 로그인 뒤의 흐름을 혼자 되풀이할 수 있게 됐다. 눌러서 되는지만 보는 Maestro 흐름을 `.maestro/`에 두고, 화면을 크게 바꾼 뒤 손으로 돌린다(`npm run e2e`, `docs/runbook.md` 11절). CI에 넣지 않고 의무도 아니다. 모양과 느낌은 지금처럼 사람이 본다.
- **커버리지**: % 강제 안 함. 참고용으로만 CI 출력.
- **CI**: GitHub Actions — static-checks → unit-tests → integration-tests 3단.
- **스펙 추적**: 모든 스펙(`docs/specs/*.md`) 끝에 BR ↔ 테스트 매핑 표. BR 추가 시 매핑 동시 추가.
- **재검토 시점**: 출시 후 6개월 또는 사용자 수가 늘어 안정성 이슈 발생 시.


## ADR-016: 수용된 보안 트레이드오프 (2인 앱 전제, honest-client 가정)
- **결정**: 아래 3가지 한계를 *알면서* 현 설계로 수용한다. 보안 규칙 동작은 변경하지 않고, 한계를 명시하고 구현 함정만 경고한다.
- **배경**: 둘만 쓰는 앱(memberIds 최대 2)이라 일부 위협은 비용 대비 효익이 낮아 honest-client 가정을 채택 (cf. vote `BR-4`).

### (1) invitations `get` 브루트포스
- 현 규칙: `allow get: if isSignedIn()` — 인증된 사용자가 코드(=문서 ID)를 알면 `get` 가능, `list: false` 로 열거만 차단.
- **위협**: 인증된 공격자가 6자리 코드를 24h 윈도 안에 추측 → 타 커플 coupleId 노출 가능 (이론상).
- **수용 이유**: 인증 필요 + TTL 24h + 발급된 코드만 유효(미발급 코드는 문서 없음) → 실효 위험 낮음. 레이트리밋은 규칙으로 불가.
- **완화책(미적용, 필요 시)**: 코드 6→8자리, 앱단 입력 시도 횟수 제한, 발급 시 만료 단축.
- **재검토 트리거**: 외부(친구 등) 사용자가 늘어 "둘만" 전제가 깨질 때.

### (2) moodChecks 문서 ID ↔ 필드 무결성
- 문서 ID 규약 `{coupleId}_{userId}_{YYYY-MM-DD}` 는 **규칙으로 강제하지 않음**. 규칙은 `coupleId` 일치 + `userId == auth.uid` 만 검증.
- **한계**: 정직하지 않은 클라이언트가 docId 를 규약과 다르게 써서 "당일 1회" 제약(같은 docId 덮어쓰기)을 우회할 수 있음.
- **수용 이유**: 데이터 격리(타 커플 접근)는 규칙으로 막혀 있고, "당일 1회"는 본인 데이터 정합성 문제일 뿐 → honest-client 가정(vote BR-4 와 동일 원칙).
- **구현 규칙**: docId 생성은 반드시 `core/utils/date.ts` 의 KST 유틸 + 표준 헬퍼로만 (ADR-009 연계).
- **2026-12-29 바꿈(ADR-044)**: "본인 정합성 문제일 뿐"은 맞지 않았다. ID를 보지 않으면 다른 사람이 내 하루 자리를 먼저 차지해 저장을 막을 수 있어, 이제 규칙이 ID를 확인한다.

### (3) users 문서 생성 순서 (chicken-and-egg) — stage-1 구현 함정
- `isMyCouple()` 등 다수 규칙이 `users/{uid}.coupleId` 를 `get` 으로 읽어 판정함.
- **함정**: 가입 직후~커플 생성 전에는 `users` 문서가 없거나 `coupleId` 가 비어 있어, 이 시점에 coupleId 의존 규칙은 모두 거부됨.
- **올바른 순서**: ① Auth 가입 → ② `users/{uid}` 생성(coupleId 비움) → ③ `couples` 생성(또는 join) → ④ `users.coupleId` 갱신. 이후부터 coupleId 컬렉션 접근 가능.
- **주의**: 커플 생성/조인 트랜잭션과 `users.coupleId` 갱신의 순서를 stage-1 에서 위 순서로 고정 (역순이면 규칙 거부로 디버깅 난해).
- **재검토 시점**: 인증 흐름 변경(소셜 로그인 추가 등) 시.


## ADR-017: App Store 공개 출시 정책 (8단계)
- **결정**: TestFlight 내부 검증을 넘어 App Store 공개 출시를 목표로 한다. 공개에 필요한 Apple 심사 요건을 8단계(`tasks/stage-8.md`)에서 충족한다.
- **배경**: "잘 되면 런칭" 목표. 신뢰 경계는 여전히 커플(2인)이라 honest-client 가정(vote BR-4, ADR-016-2)은 유효하나, 공개 배포 특유의 정책 요건이 추가된다.

### (1) 인앱 계정 삭제 (Guideline 5.1.1(v) — 필수)
- 계정 생성이 있는 앱은 인앱에서 *계정+데이터 삭제* 경로를 제공해야 함.
- **"커플 해제"와 별개**: 해제는 status='disconnected' + 30일 유예(재연결 가능). 개인 **계정 삭제**는 즉시 영구 처리.
- **구현 방식**: 클라이언트 직접 delete 금지 유지(`firestore.rules` 의 `allow delete: if false` 불변) → **callable Cloud Function** 이 본인 데이터 purge + `admin.auth().deleteUser()`. 보안 모델 그대로, 삭제는 서버 권한으로만.

### (2) Sign in with Apple (Guideline 4.8 — Google 로그인 제공 시 필수)
- 제3자 로그인(Google)을 제공하므로 **Sign in with Apple 도 반드시 함께** 제공해야 심사 통과.
- `expo-apple-authentication` + `core/auth/signInWithApple()`. `auth-couple.md` 에 BR 추가 + 매핑.

### (3) 개인정보 처리방침 + App Privacy 라벨
- 공개 호스팅된 개인정보 처리방침 URL 필수(App Store Connect + 앱 내 설정 링크).
- App Privacy "영양정보 라벨": 이메일(계정)/사진(콘텐츠)/사용 데이터 수집 신고. 제3자 추적 없음.

### (4) invite 코드 길이 재검토
- 공개로 라이브 코드가 늘면 ADR-016-1 의 브루트포스 표면 확대 → 6→8자리 격상을 출시 전 검토(stage-8 체크리스트).

- **재검토 시점**: 분석/광고 SDK 도입(ATT 필요) 또는 그룹 기능(ADR-006) 추가 시.


## ADR-018: 1차 MVP 범위 축소 + 2차 분리 (범위 재정의)
- **결정**: "0~8단계 전부를 1차로 완주" 하던 계획을, **매일 여는 핵심 6개만 1차 MVP** 로 줄이고 나머지는 **TestFlight 실사용 검증 게이트 통과 후 2차**로 미룬다.
- **배경**: 기존 로드맵(0~8)은 MVP 가 아니라 완제품 스펙이었다. 0단계 상태에서 실험 기능 3종(투표/컨디션/빙고) + 실험실 + 30일 유예 Scheduled Function + 공개 출시(Apple 로그인/계정삭제 CF)까지 1차로 묶여, 완성 전에 동력이 꺼질 위험이 컸다. 차별성·retention(기념일)·수익 관점도 약했다.

### (1) 1차 MVP — "둘이 매일 여는 이유" 6개만
1. **인증 + 커플 연결** (stage-1) — **이메일 로그인만**. 구글/Apple 제외(구글 넣으면 Apple 로그인 의무 동반). `ensureCouple` 로 발급 전 커플 선생성(auth-couple BR-0).
2. **공유 캘린더(월간 1뷰) + 사진** (stage-2 축소) — 4뷰 중 📅 월간 + 🖼️ 사진 2뷰만. 운동/데이트 뷰는 2차. 사진은 라이브러리 선택 + 압축 + **EXIF 제거**(architecture).
3. **오늘의 컨디션** (stage-3b) — 그대로. retention 동력.
4. **홈 요약 + 기념일 디데이** (stage-4 축소) — 각 feature 합성 + **사용자 지정 기념일**(`couples.anniversaryDate`, home BR-2). 알림은 **로컬만**.
5. **단순 커플 해제** (stage-6 축소) — `status:'disconnected'` 전환 + 로그아웃 수준. 30일 유예/Scheduled Function 은 2차.
6. **TestFlight 실사용 게이트** (stage-7) — 둘이 2~4주 실제 사용. "정말 매일 쓰는가" 검증. **이 게이트 통과 전에는 2차 미진입.**

추가로 1차에 반드시 포함: 비밀번호 재설정, `expoPushToken` 필드 통일(아님: fcmToken), 필요한 복합 인덱스(`firestore.indexes.json`).

### (2) 2차 — 게이트 통과 후
- **둘다좋아 투표**(stage-3a), **데이트 빙고**(stage-3c) — 신선하나 retention 약함/금방 질림. 핵심 검증 후.
- **원격 푸시**(home BR-8) — **Cloud Function 경유만**(클라이언트 직접 발송 금지). Blaze 플랜 필요.
- **실험실 탭**(stage-5) — 기능 3개+ 일 때.
- **30일 유예 + Scheduled Function**(stage-6 전체) — 운영 복잡, 공개 출시 직전.
- **공개 출시**(stage-8) — 구글/Apple 로그인, 계정삭제 Cloud Function, 개인정보 처리방침. 별도 마일스톤.

### (3) 함께 고친 구현 버그 2건 (스펙 레벨)
- **트랜잭션 내 쿼리**: auth-couple `createInvite` 의 `tx.get(query(...))` 는 Firestore 미지원 → 트랜잭션 밖 `getDocs` + `writeBatch` 로 교체(auth-couple BR-3 + 쓰기 패턴).
- **클라이언트 직접 푸시**: home `sendPushToPartner` 가 상대 토큰을 읽어 직접 발사 → 토큰 노출/스팸. 서버(Cloud Function onWrite)에서만 발송하도록 변경(home BR-8). 1차에는 원격 푸시 자체 없음.

- **트레이드오프**: stage 번호는 **재번호하지 않는다**(교차 참조 다수 보존). 대신 "1차/2차" 분류를 ADR-018·HARNESS 로드맵·current.md 에 오버레이. 일부 stage 는 "축소 구현(1차) → 나머지(2차)" 로 쪼개진다.
- **재검토 시점**: TestFlight 게이트 결과(매일 사용 여부)에 따라 2차 우선순위 재배치. 사용 동력이 약하면 투표/빙고보다 캘린더/추억 강화로 방향 전환.


## ADR-022: users create coupleId 차단 + expoPushToken 컬렉션 분리 (2026-06-12)
- **결정**:
  1. `users` **create** 규칙에 `coupleId == null` 강제 추가. 공격자가 계정 생성 시 피해자의 `coupleId`를 미리 집어넣어 커플 격리를 우회하는 경로 차단.
  2. `expoPushToken`을 `users/{uid}` 문서에서 분리 → 별도 `userTokens/{uid}` 컬렉션. `isMe(userId)` 만 read/write 허용. `users` get은 파트너에게도 열려 있으므로 token 노출 방지.
- **이유**: `users` update 규칙은 `getAfter()` 로 강화됐으나 create는 `id == userId` 만 검증 → 생성 시 coupleId 임의 삽입이 가능했음. expoPushToken은 현재 로컬 알림에만 사용(원격 미구현)이나, 파트너가 읽는 users 문서에 놓는 것 자체가 불필요한 노출.
- **트레이드오프**: Cloud Functions이 파트너 토큰을 읽으려면 admin SDK 경유 필요(2차). 현재는 원격 푸시 미구현이므로 즉각적 제약 없음.
- **배포**: `firebase deploy --only firestore:rules` 즉시 반영.

## ADR-020: Firestore Rules `getAfter()` 기반 쓰기 검증 강화
- **결정**: 아래 3개 규칙을 `getAfter()` 패턴으로 강화 (2026-06-12 배포).
  1. `users` update: `coupleId` 변경 시 `getAfter(/couples/{newCoupleId}).memberIds`에 `request.auth.uid` 포함 필수 — 클라이언트가 임의 coupleId를 집어넣어 타 커플 데이터에 접근하는 위조 차단.
  2. `couples` update: `affectedKeys().hasOnly(...)` 로 허용 연산을 `anniversaryDate` 변경 / `disconnect` / `reconnect` 3가지로 화이트리스트 — 임의 필드 수정 금지.
  3. `invitations` delete: `size() == 1` 조건 제거 → `getAfter(/couples/{coupleId}).memberIds` 포함 증명으로 교체 — 코드를 아는 제3자가 삭제해 join을 방해하는 DoS 차단.
- **추가**: `nightMessages` update에 `userId·coupleId·date·type` 불변 필드 강제 — 핵심 메타 위변조 방지.
- **이유**: 기존 규칙은 클라이언트가 제공한 값(coupleId, memberIds.size)만 검증했으나, 쓰기 트랜잭션 내 `getAfter()`를 쓰면 서버가 커밋 후 상태를 직접 읽어 검증 가능 — honest-client 가정 없이 규칙 레벨에서 차단.
- **트레이드오프**: `getAfter()` 호출 1회 = Firestore 읽기 1회 추가 비용. 트랜잭션/배치 쓰기 맥락에서만 유효(단순 set/update엔 사용 불가).
- **배포**: `firebase deploy --only firestore:rules` — 즉시 적용.

## ADR-021: 캘린더 탭 Lazy 구독 + Firestore read limit
- **결정**: 캘린더 탭 4개 뷰의 Firestore 구독을 **활성 탭에서만 연결**하고, 타입별 쿼리에 `limit(maxCount)` 를 추가 (2026-06-12).
  - `useCalendarEventsByType(coupleId | null, type)` — `coupleId=null` 전달 시 `useEffect`가 즉시 반환하여 구독하지 않음.
  - `usePhotoEvents(coupleId | null)` — 사진 탭 전용. 3종 타입별 병렬 구독 대신 `subscribeEventsSince(coupleId, since)` 단일 range 쿼리로 대체.
  - `subscribeEventsByType`: `maxCount = 100` 기본값으로 무제한 read 방지.
  - `getRecent7Days` / `getRecent7DaysGratitude`: `.slice(0,7)` 제거 → 쿼리 `limit(7)` 로 서버 차단.
- **이유**: 탭 전환 시 비활성 탭 구독이 계속 살아있으면 불필요한 Firestore read가 발생. 사진 탭의 3종 병렬 구독(`exercise/date/general` 각각 `subscribeEventsByType`)은 쿼리 3개 = 인덱스 3번 scan → `coupleId+date` 단일 인덱스 range 쿼리 1개로 통합.
- **적용 패턴**: `activeView === 'photos' ? coupleId : null` 처럼 삼항으로 null을 넘기면 훅이 구독을 해제하고 빈 배열 반환.
- **트레이드오프**: 탭 전환 시 첫 로딩 딜레이 발생 가능 (Skeleton으로 처리). 탭 유지 중에는 캐시 덕분에 재진입이 빠름.

## ADR-023: Firestore 스키마 마이그레이션 정책 (2026-06-12)
- **결정**: 운영 중 두 기기가 서로 다른 앱 버전을 실행할 수 있으므로, Firestore 스키마 변경은 아래 규칙을 따른다.
- **이유**: 한 명이 업데이트하고 상대방이 아직 구버전을 쓰는 상황에서 필드 삭제·의미 변경이 일어나면 구버전 앱이 크래시 또는 잘못된 데이터를 쓸 수 있다.

### 규칙
1. **필드는 추가만** — 기존 필드 삭제·이름 변경·타입 변경·의미 변경 금지. 새 의미가 필요하면 새 필드(`fieldV2` 등)를 추가하고 구 필드는 `optional`로 유지.
2. **삭제 3단계 절차** — 구 필드를 완전히 제거해야 할 경우:
   - 1단계: 신 필드 추가 + 신·구 필드 병행 쓰기 (배포)
   - 2단계: 양쪽 기기가 신 버전으로 업데이트됨을 확인 (TestFlight/배포 메트릭)
   - 3단계: 구 필드 읽기 코드 제거 + 신 필드만 쓰기 (다음 배포)
3. **optional 필드 기본값** — 새 필드는 TypeScript 타입에서 `?` 선택적으로 선언. 읽는 쪽은 반드시 `?? defaultValue`로 fallback 처리.
4. **열거형(enum) 확장만** — 기존 값 제거 금지. 값을 추가하는 것만 허용. 구버전이 모르는 값을 받아도 UI가 graceful degradation 해야 함.
5. **인덱스 추가는 먼저** — 새 쿼리가 필요한 인덱스는 앱 배포 전에 `firebase deploy --only firestore:indexes`로 선배포. 앱 코드와 동시 배포 시 인덱스 빌드 지연으로 쿼리 실패 가능.

- **트레이드오프**: 구 필드가 장기간 코드에 남아 기술 부채가 될 수 있다. 3단계 절차를 지키면 안전하게 정리 가능.
- **재검토 시점**: OTA(expo-updates) 도입 시 — 양쪽 동시 업데이트가 보장되면 절차를 완화할 수 있다.

## ADR-024: Cloud Functions v2 — 원격 푸시 + 데이터 정리 (2026-06-12)
- **결정**: Firebase Cloud Functions Gen 2(firebase-functions v6 + Node 20)를 사용해 (1) 원격 푸시 알림, (2) 커플 해제 30일 유예 데이터 정리를 구현한다.
- **배경**: ADR-018 2차 항목 `4′`(원격 푸시) + `6`(30일 유예). Blaze 플랜 이미 활성화.
- **선택 이유**:
  - Firestore onCreate 트리거로 클라이언트 없이 서버에서 안전하게 발송 (ADR-018(3): "클라이언트 직접 푸시 금지").
  - Admin SDK가 Security Rules를 우회해 `userTokens` 읽기 가능 → 파트너 토큰 노출 없음 (ADR-022 준수).
  - Scheduled Function은 cron 기반 1일 1회 실행 → Firestore 비용 최소.
- **구현 위치**: `functions/` (독립 Node 패키지, `firebase.json` functions 섹션 등록).
- **트레이드오프**:
  - Gen 2 함수는 Cold Start가 Gen 1보다 느릴 수 있으나, 푸시 지연 수초는 허용 범위.
  - `deleteFiles({ prefix })` Storage 삭제는 Firebase Admin SDK 비동기. 실패 시 로그만 기록하고 Firestore 정리를 우선.
- **테스트 전략**: Cloud Functions 통합 테스트는 `firebase-functions-test` + 에뮬레이터 필요. 현재 experimental 완화 적용. `active` 승격 전 매핑 완성.
- **배포 명령**: `npm --prefix functions run build && firebase deploy --only functions`

## ADR-025: App Check — DEV Debug Provider, PROD App Attest 단계적 적용 (2026-06-14)
- **결정**: `core/config/app-check.ts` 에 Firebase App Check 초기화 코드를 준비. DEV에서는 Debug Token으로 동작, PROD App Attest는 네이티브 모듈 준비 후 활성화.
- **배경**: React Native + Firebase JS SDK 조합에서 iOS App Attest를 쓰려면 `CustomProvider.getToken()` 에 Native Module 호출이 필요. 현재 `@react-native-firebase` 미사용 구조에서 추가 네이티브 작업 없이 바로 App Attest는 불가.
- **DEV 설정**:
  - `globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = true` → Firebase가 UUID debug token을 콘솔에 출력
  - Firebase 콘솔 App Check > iOS App 페이지에 해당 UUID를 등록하면 DEV 기기에서 App Check 통과
- **PROD 활성화 경로** (향후):
  - 방법 A: `@invertase/react-native-firebase` 앱 체크 모듈 추가 + `CustomProvider.getToken()` 에서 네이티브 App Attest 호출
  - 방법 B: `expo-modules-core` 기반 커스텀 Expo 모듈 작성
  - 활성화 전까지는 Firebase 콘솔 App Check enforcement를 "monitor" 모드로 유지 (차단 않고 관찰만)
- **현재 상태**: PROD에서 App Check 비활성화. Security Rules(ADR-008)가 유일 방어선. 공개 출시(8단계) 전 App Attest 활성화 목표.
- **트레이드오프**: `@react-native-firebase` 전체를 추가하면 앱 용량 + 빌드 복잡도 증가. 현재 규모(2인 앱)에서는 Security Rules만으로 충분.

## ADR-019: 비용 발생 항목 보류 — 시뮬레이터 우선 개발
- **결정**: 아래 항목은 사용자가 직접 진행 의사를 밝힐 때까지 대기. 그 전까지는 시뮬레이터에서 검증 가능한 기능 개발에 집중.
  - Apple Developer Program ($99/년) → EAS Build · TestFlight · App Store 공개 출시
  - Firebase Storage Blaze 플랜 → Storage 보안 규칙 배포 · 사진 업로드 활성화
  - Cloud Function / Scheduled Function → 원격 푸시(BR-8) · 30일 유예 커플 해제
- **이유**: 기능 완성도가 비용보다 우선. 시뮬레이터만으로 실험실 탭·UI 완성도·캘린더 추가 뷰 등 핵심 개발이 가능함.
- **현재 우선순위**: 실험실 탭(stage-5) → UI 완성도(stage-7 일부) → 캘린더 추가 뷰(stage-2′).
- **재검토 시점**: 사용자가 직접 언급할 때. AI가 먼저 제안하지 않음.

## ADR-030: Storage Rules — isSignedIn() 임시 대체 (2026-06-15)
- **결정**: `storage.rules` 의 `isMyCouple()` 헬퍼를 `isSignedIn()` 으로 임시 교체.
- **배경**: Firebase Storage Security Rules 는 Firestore Rules 처럼 `get()`으로 다른 컬렉션을 읽을 수 없다 (cross-service IAM 미비). `isMyCouple(coupleId)` 는 `firestore.rules` 에서만 동작한다.
- **현재 상태**: `isSignedIn()` — 로그인된 사용자라면 coupleId 경로를 읽고 쓸 수 있다. 커플 멤버십 검증은 클라이언트 라우팅 수준에서만 차단.
- **보안 영향**: 인증된 사용자가 타인 coupleId 경로에 이론적으로 접근 가능. 실서비스 대규모 노출 전(App Store 출시 전)에 해결 필요.
- **해결 경로** (향후): Firebase Admin SDK 기반 Cloud Function에서 파일 업로드를 중계하거나, Storage Metadata 기반 커스텀 토큰 발급 방식으로 교체. 구현 복잡도 상 1차 MVP에서는 보류.
- **재검토 시점**: 공개 출시(8단계) 전. `storage.rules` 의 관련 라인에 `// ADR-030` 주석으로 마킹됨.
- **갱신 (2026-11-03)**: 해결 경로 (A) 채택 — `storage.rules` 의 `isMyCouple()` 을 `firestore.get()` 기반 멤버십 확인으로 교체(판정 기준은 `firestore.rules` 와 동일: memberIds 포함 여부). 기존 주석의 `roles/datastore.viewer` 는 잘못된 역할이며, 필요한 것은 Storage 서비스 에이전트의 `roles/firebaserules.firestoreServiceAgent`(Firebase 공식 문서). 에뮬레이터 통합 테스트 `__tests__/integration/storage-rules.test.ts` 6건 통과(수정 전에는 타 커플 읽기·쓰기 차단 3건 실패 확인).
  - **미완료**: 실제 프로젝트 배포와 IAM 역할 부여는 하지 않음. 절차는 `docs/runbook.md` 1-2 "Storage Rules 첫 cross-service 배포".
  - **후속 (2026-11-03)**: `firestore.rules` 의 `couples` 문서 읽기 완화(`allow get: if isSignedIn()`)도 정리 — 멤버이거나 합류 대기(멤버 1명) 커플만 읽기 허용. 멤버 1명 커플은 update 규칙상 이미 누구나 합류 가능하므로 노출이 늘지 않고, 초대 코드 join 트랜잭션(비멤버의 `tx.get`)은 그대로 동작. 기존 주석의 "규칙 내부 get() 이 이 규칙을 다시 평가한다"는 설명은 사실과 달라 삭제(규칙 안의 get() 은 보안 규칙을 거치지 않음). 실제 배포는 하지 않음.

## ADR-031: ESLint v10 Flat Config — eslintrc.json 무시 주의 (2026-06-20)
- **결정**: 린트 설정의 단일 진실 소스는 `eslint.config.mjs`. `.eslintrc.json` 은 유지는 되어 있으나 ESLint v10이 `eslint.config.mjs` 를 발견하면 레거시 파일을 완전히 무시한다.
- **배경**: ESLint v10 은 `eslint.config.js/mjs` 존재 시 flat config로만 동작. 프로젝트에 `.eslintrc.json` 이 남아 있어 두 파일이 공존하지만, 실제로는 `eslint.config.mjs` 만 적용된다. 이를 모르고 `.eslintrc.json` 에 규칙을 추가하면 CI에서 무시된다.
- **CI 실패 패턴 (2026-06-20 분석)**:
  1. `Constants.expoConfig` 직접 참조 → `no-restricted-properties` error — `app.json` static import로 교체.
  2. HEX 리터럴 (`'#fff'` 등) → `no-restricted-syntax` error — `colors.text.inverse` 등 tokens 사용.
  3. 사용되지 않는 컴포넌트 파라미터 (`colors`) → `no-unused-vars` error — 파라미터 제거 또는 `_colors` 리네임.
  4. 불필요한 `eslint-disable` 주석 → `reportUnusedDisableDirectives` warning — 주석 삭제.
  5. import 순서 → `simple-import-sort` warning (`--max-warnings=0`) — `npx eslint --fix`.
- **재발 방지**: 코드 변경 커밋 전 `npx eslint . --max-warnings=0` 필수 (CLAUDE.md 커밋 체크리스트 반영).
- **로컬 제외 경로**: `.claude/**`(agent worktree), `**/*.mjs`(개발 스크립트)는 `eslint.config.mjs` ignores에 등록됨. `.gitignore` 에도 `.claude/` 추가.

## ADR-032: 사진을 Cloud Storage 대신 Firestore 에 저장 (2026-11-04)
- **결정**: 일정 사진·채팅 이미지·오늘의 밥 사진을 Firestore 에 base64 JPEG 로 저장한다. 목록용 썸네일(≈400px)은 기존 필드에 `data:image/jpeg;base64,…` 로 직접 넣고, 큰 이미지는 `couples/{coupleId}/photoData/{photoId}` 문서에 따로 저장한 뒤 기존 필드에는 `fsphoto:{coupleId}/{photoId}` 참조만 둔다.
- **배경**: Cloud Storage for Firebase 는 2026-02-03 부터 Blaze(결제 계정) 필수. 프로젝트 결제 계정(무료 체험)이 종료돼 Storage 가 402 로 모든 업로드를 거부한다. 버킷이 asia-northeast3 라 Blaze 무료 할당(us 리전 한정)도 적용되지 않는다. 사용자는 카드 등록 없이 운영하기로 결정.
- **근거**: Firestore 무료(Spark) 할당 — 저장 1GiB, 읽기 5만/일, 쓰기 2만/일, 전송 10GiB/월 — 은 두 명 사용량에 충분하다. 보안 규칙도 기존 Firestore 멤버십 검증을 그대로 쓴다.
- **제약**:
  - Firestore 문서 한도 1MiB → 큰 이미지는 긴 변 1280px 이하·JPEG 품질을 낮춰 base64 90만 자 이하로 맞춘다(넘으면 품질·크기를 단계적으로 낮춤).
  - 화질은 Storage 시절(1440px/0.75)보다 낮다.
  - 기존 Storage 에 올라간 사진은 결제 계정이 닫혀 읽을 수 없다(이전 불가).
  - Cloud Functions(원격 푸시·30일 유예 정리)도 Blaze 필요 → 동작하지 않는다. 1차 범위인 로컬 알림만 유지.
- **되돌리기**: 결제 계정을 다시 연결하면 `core/photos` 의 저장 함수만 Storage 업로드로 바꾸면 된다. 화면은 `PhotoImage`/참조 해석을 거치므로 영향이 작다.

## ADR-033: 화면 개편 — 탭 4개와 사진 중심 (2026-12-28)
- **결정**: 탭을 오늘·채팅·캘린더·우리 네 개로 줄이고, 두 사람의 사진과 하루 흐름을 중심으로 화면을 다시 만든다. 공통 원칙과 화면별 설계는 `docs/specs/redesign.md`, 작업 순서는 `tasks/redesign.md`.
- **이유**: 하루 한 번 쓰는 컨디션과 켜고 끄기만 하는 실험실이 탭을 차지하고, 매일 쓰는 기능은 홈에 나오지 않았다. 모든 화면이 "목록 + 입력 폼"으로 같아 보였다.
- **없애는 것**: 컨디션·실험실·설정 탭, 우측 사이드바, 캘린더의 운동·데이트·사진 보기와 히트맵, 컨디션의 에너지 1~5, 빙고의 개인 모드와 동시 3판, 당겨서 새로고침.
- **바뀌는 앞선 결정**:
  - ADR-010(라이트 모드 전용)을 대신한다. 밝은 화면과 어두운 화면을 모두 지원하고, 화면 모드는 기기 설정 따라가기·밝게·어둡게 가운데 고른다.
  - `FRONTEND_RULES.md`의 "모든 리스트 화면 RefreshControl 필수"를 뺀다. 실시간 구독으로 갱신되므로 당겨서 다시 읽을 것이 없다.
  - 실험실 탭의 켜고 끄기는 설정의 "쓰는 기능"이 대신한다. 기능을 꺼도 탭은 그대로 두고, 오늘·우리 탭에서 그 기능만 빠진다.
- **트레이드오프**: 기존 화면 대부분을 새로 쓴다. 기존 기록은 지우지 않고 새 화면에서 그대로 보인다.

## ADR-034: 화면에서만 가리는 것 (2026-12-28)
- **결정**: 오늘의 고마움에서 내가 적기 전의 상대 글, "어디 갈까"에서 공개 전의 상대 선택은 화면에서만 가린다. 데이터는 상대 기기에도 내려온다.
- **이유**: 두 사람만 쓰는 앱이고(ADR-016의 전제), 규칙으로 막으려면 문서를 둘로 나누고 서버가 공개 시점을 정해야 한다. 서버 코드는 지금 돌릴 수 없다(ADR-032).
- **예외**: 위시리스트의 "찜"은 상대에게 숨기는 것이 목적이므로 사람별 문서에 따로 둔다. 상대는 규칙으로도 읽을 수 없다.

## ADR-035: 읽은 시각은 사람별 하위 문서에 (2026-12-28)
- **결정**: 채팅을 어디까지 읽었는지는 `couples/{coupleId}/readStates/{userId}`에 저장한다. 안 읽은 표시와 "읽음"이 이 값 하나를 함께 쓴다.
- **이유**: 설계는 `couples` 문서의 필드로 적었지만, 그러면 읽을 때마다 커플 문서가 바뀌어 그 문서를 구독하는 모든 화면이 다시 그려지고 커플 문서의 수정 규칙도 넓어진다. 하위 문서로 나누면 본인 것만 쓰게 막기도 쉽다.

## ADR-036: 사진 목록을 따로 둔다 (2026-12-28)
- **결정**: 일정 사진·오늘의 밥·처음 한 것들·빙고 칸의 사진을 올릴 때마다 `couples/{coupleId}/album/{photoId}`에 날짜·출처·썸네일을 적은 한 줄을 원본과 같은 트랜잭션에서 쓴다. 우리 탭의 사진 묶음과 오늘 탭의 "작년 오늘"은 이 목록만 읽는다.
- **이유**: 사진이 네 컬렉션에 흩어져 있어 "11월 사진"을 보려면 컬렉션마다 조회해 합치고 다시 나눠야 한다. 일정 사진은 자기 날짜가 없어 일정까지 읽어야 한다. 목록이 있으면 날짜 하나로 세고, 나눠 읽고, 가장 가까운 묶음을 찾는다.
- **비용**: 썸네일이 두 곳에 있다. 한 장에 약 20KB라 1,000장이면 20MB이고 무료 저장 한도 1GiB의 2%다. 사진 원본 문서가 훨씬 크다(장당 최대 900KB).
- **예전 사진**: 우리 탭에 처음 들어올 때 기기마다 한 번 채운다. 문서 ID가 정해져 있어 두 기기가 함께 돌아도 겹치지 않는다. 결제 계정이 닫혀 읽을 수 없는 옛 Storage 사진도 썸네일은 보인다.
- **채팅 사진은 넣지 않는다.** 설계에서 그렇게 정했다.

## ADR-037: 기능은 처음부터 켜져 있다 (2026-12-28)
- **결정**: `featureSettings` 문서가 없으면 그 기능을 켜진 것으로 본다. 전에는 꺼진 것으로 보았다.
- **이유**: 실험실 탭이 있을 때는 골라 켜는 것이 자연스러웠지만, 개편 뒤에는 오늘 탭과 우리 탭이 기능들로 채워진다. 꺼진 채로 시작하면 새 커플의 두 탭이 비어 보인다. 확정한 설계의 빈 상태("시작하기")도 켜져 있을 때를 그린 것이다.
- **영향**: 예전에 한 번도 고르지 않은 기능이 새로 나타난다. 직접 끈 기능은 꺼진 채로 남는다.

## ADR-038: 일정의 시각은 날짜와 따로, 알림은 휴대폰마다 건다 (2026-12-28)
- **결정**: 일정의 시각은 `date`에 합치지 않고 `time`에 KST 'HH:mm'으로 따로 둔다. 없으면 하루 종일이다. 알림을 켰는지는 일정의 `reminders`에 저장해 두 사람이 함께 쓰고, 실제 예약은 휴대폰마다 로컬 알림으로 한다.
- **이유**:
  - `date`는 고른 날의 UTC 00:00이고 달력·연속 기록·사진 묶음이 모두 이 약속에 기대고 있다. 시각을 합치면 한국 저녁 일정이 다른 날로 계산되는 자리를 전부 다시 살펴야 하고, 휴대폰에 깔린 이전 앱은 날짜를 틀리게 보여 준다.
  - 두 휴대폰에 한꺼번에 알리려면 서버가 보내야 하는데 지금은 서버 코드를 돌릴 수 없다(ADR-032).
- **트레이드오프**: 상대가 만든 일정의 알림은 내가 앱을 한 번 연 뒤에 걸린다. 한국 밖에서도 시각은 한국 시각으로 읽는다. 휴대폰이 예약해 두는 수에 한계가 있어 가까운 40개만 건다.

## ADR-039: 처음 한 것들은 일정의 사진을 베껴 온다 (2026-12-29)
- **결정**: 지난 일정에서 "처음으로 남기기"를 누르면 그 일정의 대표 사진을 새 `photoData` 문서로 베낀다. 같은 원본을 함께 가리키지 않는다. 베낀 사진은 우리 탭의 사진 목록(`album`)에 넣지 않는다.
- **이유**: 사진 원본은 기록 하나에만 속한다는 약속(기록과 함께 쓰고 함께 지운다) 위에 저장·교체·삭제가 만들어져 있다. 함께 가리키면 일정을 지우는 순간 처음 한 것들의 사진이 사라지고, 반대로 남기려면 누가 쓰고 있는지 세어야 한다.
- **비용**: 남긴 일정마다 사진 한 장이 더 저장된다. 긴 변 800, 품질 75로 줄인 사진 일곱 장을 재 보니 base64로 13만~34만 자였다. 처음 한 것들은 수십 건 정도일 것으로 보고 받아들인다.
- **지우기**: 사진 목록에는 일정 사진만 나오므로 거기서 지워도 처음 한 것들의 사진은 남는다. 처음 한 것들에서 고치기로 뺀다.

## ADR-040: 끊은 연결은 조건부로 되돌린다 (2026-12-28 사용자 결정)
- **결정**: 연결을 끊은 사람은 되돌릴 수 있다. 두 사람 모두 아직 새 연결을 시작하지 않았을 때만이다. 한 사람이라도 새 코드를 만들었거나 다른 사람과 이어졌거나 계정을 지웠으면 서버가 거절한다. 상대가 원하지 않으면 다시 끊을 수 있다.
- **이유**: 실수로 끊은 연결을 바로 살릴 수 있어야 한다. 새 연결을 시작한 뒤에 되돌리면 그 사람이 두 커플에 걸친다.
- **방법**: 끊어도 `users.coupleId`를 비우지 않고 끊긴 커플을 가리키게 둔다. 새 연결을 시작할 때 다른 곳을 가리킨다. 규칙은 두 사람의 문서가 아직 이 커플을 가리키는지만 본다(`isRestoreUpdate`). 따로 시한을 재거나 요청 문서를 둘 필요가 없다.
- **대신하는 결정**: 2026-11-06의 "일방적 복원 금지".
- **트레이드오프**: 끊긴 뒤에는 상대의 문서를 읽을 수 없어, 되돌릴 수 있는지는 눌러 봐야 안다. 거절되면 새 연결을 시작했거나 계정을 지웠다는 것까지만 알리고 어느 쪽인지는 말하지 않는다. 2026-12-29 이전 앱은 켤 때 끊긴 참조를 지우므로, 상대가 그 앱을 열었으면 되돌릴 수 없다.

## ADR-041: 계정을 지우면 내가 남긴 것만 지운다 (2026-12-28 사용자 결정)
- **결정**: 계정을 지울 때 로그인 계정과 프로필, 내가 적고 올린 글과 사진을 지운다. 지금 연결뿐 아니라 지난 연결의 것도 지운다. 상대가 적고 올린 것과 둘이 함께 만든 것(투표 결과, 함께 하는 빙고판)은 남긴다.
- **이유**: 내 것은 내가 지울 수 있어야 하고, 상대의 것까지 지울 권리는 없다. 함께 만든 것은 한 사람의 몫을 떼어 내면 뜻이 없어진다.
- **방법**: 서버 코드를 돌릴 수 없어(ADR-032) 앱이 직접 지운다. 평소에는 상대에게 보낸 말이나 적은 고마움을 지울 수 없으므로, 탈퇴 표식이 찍힌 사람에게만 "내 것을 찾아 지우기"를 연다(`firestore.rules`의 `isLeaving`). 표식이 찍히면 읽기와 쓰기는 모두 닫힌다.
- **한꺼번에 되지 않는다**: 기록이 많으면 여러 번에 나눠 지운다. 중간에 멈추면 "마저 지우기"로 알리고 남은 것부터 이어서 한다. 연결과 프로필은 첫 트랜잭션에서 함께 정리되므로, 멈춰도 상대에게는 이미 끊긴 상태다.
- **대신하는 결정**: 2026-11-06의 "계정만 삭제하고 공유 기록은 보관".
- **지우지 못하는 것**: 예전 Storage에 올라간 사진 파일(결제 계정이 닫혀 저장소가 거절한다). 올린 사람이 적히지 않은 옛 일정 사진은 원본을 올린 사람으로 가린다.

## ADR-042: 화면은 스스로 옮기지 않고 상태를 따라간다 (2026-12-29)
- **결정**: 로그인·이름·연결·끊김·계정 삭제 상태를 `auth.store` 한곳에 두고, 그 상태에서 들어갈 수 있는 화면만 연다(`core/auth/place.ts`, `Stack.Protected`). 가입, 연결, 끊기, 되돌리기, 계정 삭제가 끝나면 상태만 바꾼다.
- **이유**: 전에는 화면마다 `router.replace`로 옮겨서, 상대가 끊거나 이어진 순간과 내가 누른 순간이 겹치면 두 번 옮기거나 뒤로 가기로 들어갈 수 없는 화면에 닿았다. 상태가 여덟 가지로 늘면 옮기는 자리를 빠짐없이 맞추기 어렵다.
- **연결한 뒤의 걸음은 기기에**: 사귄 날과 커버를 어디까지 했는지는 `AsyncStorage`에 적는다. 두 사람이 저마다 지나는 것이고, 서버에 두면 예전 커플이 모두 "아직 안 함"이 된다.
- **트레이드오프**: 약관과 계정 삭제처럼 여러 상태에서 열리는 화면은 뒤에 있던 화면이 사라져도 남는다. 그때 뒤로 가기가 갈 곳을 따로 정해야 한다(`components/goBack.ts`).

## ADR-043: 채팅의 하트와 작은 사진은 메시지 안에 둔다 (2026-12-29)
- **결정**:
  - 하트는 메시지 문서의 `reactions` 맵에 사람마다 한 칸으로 둔다. 규칙은 자기 칸만 고칠 수 있게 연다.
  - 사진을 보낼 때 480px 작은 사진을 만들어 메시지 문서의 `thumb`에 함께 넣는다. 대화는 이것만 그리고, 원본은 크게 볼 때 읽는다.
  - 메시지 ID는 보내기 전에 앱이 정한다.
- **이유**:
  - 하트를 따로 모으면 대화를 읽을 때마다 문서를 한 번 더 읽고 두 구독을 맞춰야 한다. 메시지 안에 두면 실시간 구독 하나로 함께 온다.
  - 전에는 대화를 올릴 때마다 사진 원본(최대 90만 자)을 한 장씩 읽었다. 작은 사진은 8만 자 이하이고 메시지와 함께 온다.
  - ID가 먼저 있으면 응답을 받지 못해 다시 보내도 둘이 되지 않고, 보내지 못한 말이 다시 갈 때 화면의 자리도 그대로다.
- **트레이드오프**:
  - 최신 50개가 모두 사진이면 채팅을 열 때 최대 4MB를 읽는다. 예전 방식의 원본 50장보다는 적다.
  - 실시간으로 보는 것은 최신 50개다. 그보다 앞의 말에 상대가 남긴 하트는 대화를 새로 읽을 때 보인다.
  - 휴대폰에 깔린 이전 앱은 하트와 고정한 말을 보여 주지 않는다. 새 규칙에서도 이전 앱이 보내는 메시지는 그대로 받는다.

## ADR-044: 규칙이 값의 모양과 문서 ID까지 확인한다 (2026-12-29)
- **결정**: 화면이 읽는 칸은 규칙이 종류와 길이를 확인하고, 문서 ID가 자리를 뜻하는 기록(상태 한 줄, 고마움, 한 마디, 끼니 칸, 쓰는 기능)은 ID도 확인한다. 만든 때와 끊은 때는 서버의 시각만 받는다. 앱에서도 읽지 못하는 기록은 그것만 빼고 그린다(`readEach`).
- **배경**: 규칙을 따로 검토해 보니, 모르는 사람이 두 사람의 기록을 읽는 길은 없었지만 앱을 못 쓰게 만드는 길이 있었다. 앱이 아닌 도구로 글자 자리에 다른 값을 하나 넣으면 상대의 앱이 켤 때마다 멈췄고, 초대 코드를 한 번 본 사람이 남의 하루 자리를 미리 차지할 수 있었고, 이어진 채로 새 연결을 하나 더 만들 수 있었다. 예전 규칙에도 있던 것이다.
- **확인한 방법**: 막아야 하는 요청 30묶음을 통합 테스트로 먼저 만들어 29묶음이 뚫리는 것을 본 뒤 고쳤다(`hostile-writes.test.ts`). 휴대폰에 깔린 이전 앱의 저장·읽기 100가지와 지금 앱의 77가지를 새 규칙에 다시 돌려 결과가 같은 것도 확인했다(`tasks/deploy-check.md`).
- **알고 두는 것**:
  - 상대가 내 채팅 사진의 원본을 지울 수 있다. 원본 문서에는 어디에 쓴 사진인지가 없고, 대화의 작은 사진은 남는다.
  - 모르는 사람이 작은 커플 문서를 여러 개 만드는 것은 규칙으로 세지 못한다.
  - 기록에 모르는 칸을 더 넣는 것은 채팅·칭찬·설정·초대·연결 문서에서만 막는다.
- **트레이드오프**: 저장하는 칸을 더하거나 길이를 늘릴 때 규칙도 함께 고쳐야 한다. 빠뜨리면 저장이 거절되므로 통합 테스트에서 바로 드러난다.

## ADR-045: 배포용 빌드에서만 생기는 컴파일러 버그를 피한다 (2026-12-29)
- **결정**: `조건 ? { k: await … } : …`처럼 삼항식의 갈래에 `await`가 든 객체나 배열을 바로 두지 않는다. 우리 코드는 린트가 막고, 라이브러리까지 든 배포용 묶음은 `npm run check:release`가 훑는다. 배포용 묶음의 코드 줄이기(minify)는 켜지 않는다.
- **배경**: 배포용 빌드는 코드를 Hermes 컴파일러로 미리 옮긴다. React Native 0.85.3에 든 컴파일러(250829098.0.10)는 이 모양의 값을 빈 객체로 만든다. 테스트(Jest)는 이 컴파일러를 쓰지 않아 알 수 없다. 비슷한 버그 셋은 `babel-preset-expo`가 이미 피해 가지만([react-native#56816](https://github.com/react/react-native/pull/56816)) 이것은 빠져 있다.
- **찾은 과정**: 배포용 코드를 iOS 27.3 시뮬레이터에서 돌려 보다가, 코드를 줄여 묶은 시험판만 로그인한 뒤 기록을 하나도 읽지 못했다. 줄이는 과정에서 Firebase의 `if (!user) return null; … return { accessToken }`이 `user ? { accessToken: await … } : null`로 합쳐져 로그인 토큰이 사라졌다. Xcode의 Release 빌드는 줄이지 않으므로 괜찮고, 지금 배포용 묶음에는 이 모양이 하나도 없다.
- **지킬 것**: 앱을 다시 설치하지 않고 고치는 방식(OTA)을 시작하면 `expo export`는 코드 줄이기가 기본이다. `--no-minify`로 묶지 않으면 받은 사람이 모두 로그인하지 못한다.
- **재검토 시점**: React Native를 올릴 때. 위 모양이 배포용 빌드에서 제값을 내면 린트 규칙과 검사 명령을 지운다.

## ADR-046: 설계에 없어 추천으로 정한 것 (사용자가 맡겨 추천으로 정함, 2026-12-28~29)
- **배경**: 확정된 설계가 정하지 않은 자리를 구현하며 정했다. 사용자가 "결정이 필요한 사항은 그냥 추천으로 진행"하라고 맡긴 것이라, 써 보고 다르게 바꿔도 된다. 자세한 동작은 각 스펙에 있다.
- **오늘 탭**
  - 자정부터 5시까지는 "잘자" 한 마디만 권한다. 그때 저녁 밥을 찍으면 새 날의 기록이 되기 때문이다.
  - 내 상태는 "나 · …" 줄에서 언제든 남기거나 고친다. 오늘 할 것에 이미 있으면 그 줄은 숨긴다.
  - 오늘 할 것 알림은 처음에 꺼 둔다. 예전의 저녁 8시 기분 알림은 없앴다.
- **캘린더, 일정, 어디 갈까**
  - 날을 고르지 않으면 그 달의 일정을 모두 보여 준다. 새 일정의 유형은 데이트가 기본이다.
  - 일정 알림은 두 사람이 함께 고르지만 울리는 시각은 휴대폰마다 정한다.
  - "어디 갈까" 줄은 늘 둔다. 못 본 결과가 있으면 그 줄에서 알리고, 7일 안의 것만 들어갈 때 한 번 먼저 보여 준다.
  - 고르는 중에는 누구나 그만둘 수 있고 후보는 남는다. 같은 곳은 두 번 적히지 않는다.
- **우리 탭의 기록**
  - 오늘의 밥, 자기 전 한 마디, 오늘의 고마움은 "매일 남기는 것"으로 따로 묶는다.
  - 새 칭찬은 하나씩 열기 전에는 목록에 넣지 않는다.
  - 위시리스트의 +는 늘 내 목록에 넣는다. 위시의 사진은 사진 묶음에 넣지 않고, 찜은 기록 파일에도 담지 않는다.
  - 빙고는 마지막에 시작한 판을 지금 판으로 본다. 상대가 먼저 새 판을 시작했으면 내 판을 시작하기 전에 묻는다.
- **채팅**
  - 5분 안에 이어 보낸 말은 한 묶음이다. 하트는 내 말에도 남길 수 있다. 사진은 한 번에 열 장까지 고른다.
  - 끊긴 동안 고른 사진은 기다렸다가 고른 순서로 보낸다. 앱을 끄면 사라진다.
  - "읽음"은 내 마지막 말 아래에만 둔다. 보낸 말을 지우는 기능은 없다.
- **시작, 연결, 계정**
  - 상대의 코드를 넣으면 내가 만들어 둔 코드는 저절로 거둔다. 코드를 잘못 넣어도 끊은 연결을 되돌릴 기회는 남는다.
  - 연결 끊기는 인터넷이 없으면 미뤄 두지 않고 그 자리에서 실패로 알린다.
  - 끊긴 화면은 상대가 계정을 지웠는지 새로 연결했는지 말하지 않는다.
  - 계정을 지워도 함께 만든 투표 결과와 빙고판은 남는다.
- **모든 화면**
  - 누르는 영역은 44pt 이상이다. 글자는 휴대폰의 크기 설정을 따르되 두 배까지, 좁은 자리에서는 1.4배까지만 커진다.
  - 켜는 그림은 첫 화면이 정해질 때까지 두고, 2초가 지나면 걷는다.
  - 읽지 못하는 기록은 그것만 빼고 그린다. 저장은 60초가 지나면 그만두고 알린다.
  - 화면 흐름 자동 확인(Maestro)은 손으로 돌리고 GitHub 검사에는 넣지 않는다.
