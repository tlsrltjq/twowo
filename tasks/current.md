# 현재 작업 컨텍스트 (진행 추적용 — SSOT)

> 이 파일은 **단계 진행 상황의 단일 진실 소스(SSOT)** 입니다.
> 단계별 "계획서"는 `stage-N.md`에 있고 거의 수정되지 않습니다.
> 이 파일은 매 세션마다 자유롭게 갱신됩니다.

## 지금 단계: 7단계 — 마무리 + 배포
> 상세 계획은 `tasks/stage-7.md` 참고 (ADR-018 1차 MVP 마지막 단계)

## 2026-12-28 결함 수정과 화면 개편

- **결함 30건**: 항목마다 처리 결과를 [결함 표](defects-2026-12-28.md)에 적었다. 화면 개편에서 없어지거나 새로 만드는 화면의 결함은 개편에서 처리한다.
- **화면 개편**: 확정된 설계를 `docs/specs/redesign.md`와 화면별 스펙으로 옮겼다. 구현한 묶음과 남은 묶음은 [개편 작업](redesign.md)의 체크로 본다.
- **구현한 묶음**: 0 바탕, 1 프로필·커버, 2 탭 네 개·오늘·우리·사진 보기, 3 매일 쓰는 기능, 4 일정(캘린더·일정·어디 갈까), 5 쌓는 기록. **남은 묶음**: 6 시작과 설정, 7 채팅 동작, 8 위젯.
- **운영에 배포하지 않은 것**: 11-15부터의 `firestore.rules` 변경 전부와 `firestore.indexes.json`에 더한 인덱스. 배포 전에는 새 앱의 안 읽은 표시, 지난 기록 목록, 커버·프로필 사진, 사진 묶음(일정 사진 올리기 포함), 하트, 투표의 고르기·그만두기·뽑기, 처음 한 것들과 노래의 고치기, 위시리스트의 받았어요 시각과 찜, 넣은 칭찬 목록, 칭찬 읽음이 운영에서 동작하지 않는다.

## 2026-11-15 실기기 제외 후속 보강 (2026-12-28 검증·커밋)

- 사진 원본·메타·부모 기록을 한 트랜잭션으로 저장·교체·삭제하고, 같은 작업 ID의 재시도는 중복을 만들지 않는다. 계정·커플이 바뀌면 사진 캐시와 늦게 끝난 로그인 결과를 버린다. 해제 뒤 기록 삭제와 빙고·투표 등 실험 기능의 접근 규칙을 보강했다. 상세와 남은 항목은 [후속 보강](nondevice-hardening.md) 참고.
- 검증(2026-12-28): 단위·화면 282개 통과·1개 건너뜀(62개 모음), Auth/Firestore/Storage 에뮬레이터 통합 131개 통과(13개 모음), 타입·전체 린트 통과.
- **미실시**: `firestore.rules` 변경의 운영 배포, 새 앱 설치, 실제 JPEG·EXIF와 실기기 확인. 앱 강제 종료 뒤 자동 재전송은 미구현.
- 다음: 운영 규칙 배포 여부를 정하고, 대용량 분할 백업·복원·App Check·알림 순서를 정한다.

## 2026-11-07 5번 수동 백업·알림 안내·사진 삭제

- 사용자 선택대로 무료 운영을 유지하고 **설정 → 기록 보관 → 공유 기록 파일로 내보내기**를 추가했다. 현재 커플의 기록·참조된 Firestore 사진을 JSON으로 보관하고 계정·토큰·초대는 제외한다. 사진 누락·외부 링크는 별도로 알린다. 자동 복원·암호화·자동 백업은 미지원이다.
- 종류별 1,000개·JSON 800만 자 상한을 넘으면 잘라내지 않고 실패를 알린다. 내보내는 도중 여러 문서가 바뀌면 동일 시점 사본은 보장하지 않는다. [상세 스펙](../docs/specs/record-export.md) 참고.
- 사진 삭제 실패를 숨기고 메타데이터/일정만 지우는 문제를 수정 전 2개 실패 테스트로 재현했다. 현재 일정 사진의 원본·목록·일정 변경을 원자적으로 처리하고 서버 거부 시 모두 보존한다. 과거 Storage 객체의 정리는 별도이며 접근 불가로 실패할 수 있다.
- 알림 설정에서 기기 권한과 원격 알림 미지원을 구분하고, 권한 오류·설정 복귀를 처리한다. 연결 해제·탈퇴 전에 파일로 보관하라는 안내를 추가했다. 유료 서비스·새 패키지는 추가하지 않았다.
- 검증: 현재 체크아웃 단위·화면 **270개 통과, 1개 건너뜀(59개 모음)**, Auth/Firestore/Storage 통합 **93개 통과(11개 모음)**, 타입·전체 린트·iOS JS 번들 생성 통과. 최초 통합 실행에서 채팅 Listen의 gRPC resource-exhausted 오류로 1개 실패했으며 독립 재실행과 전체 재실행 모두 통과했다. 간헐 원인은 확정하지 않았다.
- **기기 미확인**: 최신 앱 iPhone 재설치·파일 공유 시트의 실제 저장/열기·물리 네트워크 전환·백그라운드 알림. 이번 5번은 로컬 구현/검증이며 추가 서버 배포·push는 하지 않았다.
- **남은 제품/보안 작업**: App Check, 실제 기기 두 계정 전체 흐름, 자동 복원·대용량 분할 백업, 사진 업로드 중단/동시 삭제 경합과 실험 기능 사진 정리 보강. 1~5번의 이번 수정이 모든 상황 검증이나 공개 출시 승인을 뜻하지 않는다.
- 다음: 기기 사용이 가능할 때 최신 앱 설치 후 두 계정 연결·해제·재연결과 파일 저장/열기를 확인한다. 사용자가 지금 연결할 수 없다고 답했으므로 기기 확인을 보류한다.

## 2026-11-06 4번 첫 연결 흐름

- 현재 로그인 계정·연결 도움말·다른 계정 로그인·계정 관리 진입을 제공한다. 한 사람만 코드를 만들도록 안내하고 둘 다 만든 경우 내 대기 초대 취소 후 상대 코드로 합류할 수 있다.
- 단독 초대 상태는 재로그인해도 메인 진입이 되지 않도록 로그인·시작 분기를 통일했다. 이미 두 명이 된 연결은 초대 취소로 끊지 않는다. 공유 시트 오류와 중지 계정 오류 안내를 추가했다.
- 관련 단위 30개, 통합 83개 통과. 시뮬레이터에서 최신 개발 앱의 로그인 화면을 확인했으며 로그인 이후 새 연결 화면의 실제 조작은 미확인이다.
- 후속: 사용자가 수동 파일 내보내기를 선택했으며 위 2026-11-07 기록으로 이어진다.


## 2026-11-06 3번 두 계정 연속 검증

- 독립된 로컬 Auth 계정 2개와 실제 앱 서비스 함수를 사용해 초대·실시간 채팅·일정·컨디션·사진·해제·재연결·재로그인·탈퇴를 연속 확인했다. 통합 10개 모음 82개 통과.
- 범위와 남은 기기·네트워크 검증은 [두 계정 검증 기록](../docs/two-account-qa.md)에 명시했다. 모든 상황을 검증했다는 뜻은 아니다.
- 다음: 4번 연결 화면의 계정 변경·도움말·막힌 경로 해소.


## 2026-11-06 보안 평가 후 2번 조치

- 사용자 선택: **계정만 삭제하고 공유 기록은 보관**, 화면에서 명확히 안내.
- 탈퇴 전 비밀번호 재인증·토큰 갱신을 수행하고, 연결 해제·프로필/푸시 토큰/현재 초대 정리를 하나의 트랜잭션으로 처리한 뒤 Auth 계정을 삭제한다. users에는 재접근 차단용 id·null coupleId·탈퇴 요청 시각만 남는다. 공유 기록과 상대방 계정은 보존한다.
- 마지막 Auth 삭제 실패 시 마무리 화면을 표시하고 다음 로그인/재실행에서도 재시도할 수 있다. 연결 전에도 계정 관리·탈퇴 진입이 가능하다. 탈퇴 화면·약관·개인정보 안내를 실제 보관 범위와 맞췄다.
- 기존 토큰·프로필 재생성·재연결은 차단하며, 최근 재인증 없는 직접 요청은 거부한다. 예약 정리 소스는 탈퇴자가 포함된 공유 기록을 보존한다(함수 운영 배포 없음).
- 수정 전 단위 3개 실패·서버 규칙 3개 실패 확인. 최종 Auth/Firestore/Storage 통합 81개, 현재 체크아웃 단위·화면 259개 통과·1개 건너뜀, 타입·린트·Functions 빌드·iOS JS 번들 생성 통과. 예약 정리는 격리 환경에서 40일 지난 공유 기록과 상대의 새 연결 보존을 확인했다.
- Jest가 .claude 작업 복사본까지 검사하던 설정을 고쳤다. 앞선 688/695개 결과에는 이전 작업 복사본이 섞였으며 현재 코드 기준 수치는 259개다.
- 운영 Firestore·Storage 규칙 배포 완료. 새 탈퇴 화면·앱 코드는 iPhone에 아직 재설치하지 않았고 실제 계정 탈퇴는 수행하지 않았다. 다음은 **3번 두 계정 실패·재시작·해제·재연결 검증**이다.


## 2026-11-06 보안 평가 후 1번 조치 완료

- 초대 없는 직접 합류를 막고, 현재 초대의 발급자·커플·미사용·서버 시각 만료·가입자 미연결 상태를 서버에서 검증한다. 멤버 추가·사용자 연결·초대 사용 표시가 원자적으로 일어나야 한다. 현재 앱의 쓰기 형태를 유지해 재설치가 필요 없다.
- `users.accessDisabled` 관리자 필드로 Firestore·Storage의 기존 인증 접근도 차단한다. 일반 클라이언트는 해당 필드를 변경할 수 없다.
- 공개 Git 이력과 운영 Auth를 대조한 test_a/test_b 2개를 비활성화하고 토큰 폐기·접근 차단 필드를 적용했다. 관리자 API 재조회로 상태를 확인했다. 기존 커플·사진·대화와 다른 계정은 보존했다. 이미 내려받은 사본과 기존 Storage 다운로드 링크는 이번 차단으로 회수되지 않는다.
- 수정 전 신규 회귀 테스트 16개 중 11개 실패, 추가 활성 연결 참조 삭제 우회 테스트 1개 실패를 확인했다. 수정 후 통합 7개 모음 70개 통과, 단위 145개 모음 688개 통과·3개 건너뜀, 타입·전체 린트 통과. Firestore·Storage 규칙을 pair-38a4e 운영에 배포했다. 배포 뒤 실제 두 계정의 기기 연결은 미확인이다.
- 다음 순서: **2번 탈퇴 재인증·해제·삭제 순서와 안내 일치** → 3번 두 계정 실패/복구 검증 → 4번 첫 사용 흐름 → 5번 알림·백업·사진 보관. 1번 완료가 전체 보안 평가 통과를 뜻하지 않는다.


## 5단계 완료 기록
- ✅ app/(tabs)/settings.tsx — 커플 정보/닉네임/기념일/로그아웃/커플 해제 UI
- ✅ core/couple/disconnect.ts — disconnectCouple / reconnectCouple (BR-D1/D4)
- ✅ app/_layout.tsx — couples.status 구독 → disconnected 감지 시 setCoupleId(null) (BR-D2)
- ✅ core/notifications/ — 권한+Push Token+로컬 알림 스케줄 (BR-4/5/6)
- ✅ 단위 테스트 3종 green (disconnect.test.ts BR-D1/D4)
- ✅ tsc --noEmit 0 errors

## 진행 체크 (stage-7.md 목표)
- [x] UI 다듬기 — 로딩/에러/빈 상태 전 화면, SafeAreaView+KAV
- [x] 아이콘/스플래시/lottie 자산 연결
- [x] husky + lint-staged
- [x] app.json 빌드 설정 (version/buildNumber/bundleIdentifier/scheme)
- [x] eas.json preview 프로필 설정
- [x] 빈 상태 일러스트 이미지 — SVG 컴포넌트 3종(CalendarEmpty/ChatEmpty/ListEmpty) + EmptyState illustration prop
- [x] netinfo 오프라인 배너 UI 구현 — 이미 존재 (design-system/OfflineBanner.tsx)
- [ ] EAS Build + TestFlight 제출 (Apple Developer Program 필요)

## 버그 수정 완료 (세션 중)
- ✅ `createInvite` LIST→GET 방식 (Firestore allow list:false 우회) — `core/couple/index.ts`
- ✅ 로그아웃 → 로그인 리다이렉트 — `app/(tabs)/_layout.tsx` auth guard
- ✅ testID 추가 (input-email/password/go-signup/btn-signout) — Maestro E2E 검증 완료
- ✅ Maestro E2E: 코드 생성(XLS5MP) PASS / 로그아웃 리다이렉트 PASS

## 2차 기능 선구현 상태
> ADR-018 기준 이 기능들은 **2차** (TestFlight 게이트 통과 후 진입). 코드는 이미 존재하고 동작하지만,
> 스펙 BR↔테스트 매핑 완성·`active` 승격은 2차 단계에서 한다.
> 현재는 `experimental` 상태로 간주하고 7단계(TestFlight) 완료 기준에 포함하지 않는다.

| 기능 | featureId | 구현 | 스펙 | 테스트 | 상태 |
|------|-----------|------|------|--------|------|
| 실시간 채팅 | (고정 탭 — registry 미등록) | ✅ | ✅ `docs/specs/chat.md` | ✅ BR-1~9 완성 | active (고정탭) |
| 둘다좋아(투표) | date-decision | ✅ | ✅ `docs/specs/vote.md` | ⬜ 매핑 미완 | experimental |
| 데이트 빙고 | couple-bingo | ✅ | ✅ `docs/specs/bingo.md` | ⬜ 매핑 미완 | experimental |

## UI 다듬기 완료 (stage-7)
- ✅ 키보드 밀림 — couple-connect/settings KAV 추가, 모달 3종 KAV 추가
- ✅ 에러 핸들링 — lab.tsx toggle 실패 Alert 추가
- ✅ SafeAreaView — couple-connect 추가
- ✅ ScrollView 하단 여백 — calendar/home/date-decision paddingBottom 추가 (FAB 가림 방지)
- ✅ 로딩 분기 — home 일정 섹션 null→Skeleton
- ✅ accessibilityLabel — 메뉴/뒤로가기/삭제 아이콘 버튼 5곳

## 정합성 수정 완료 (P0~P5)
- ✅ P0: ESLint 0 warnings — exhaustive-deps disable-line, 테스트 파일 규칙 완화, import sort 자동 수정
- ✅ P1: 통합 테스트 인프라 — jest.config.integration.js, firebase.test.json, CI 에뮬레이터 설정

## 버그 수정 완료 (세션 중 — 2026-06-15 20차)
- ✅ Firebase Storage 403: storage.rules isMyCouple()→isSignedIn() (cross-service IAM 미비, ADR-030 TODO)
- ✅ fromFirestore null crash: updatedAt null guard (serverTimestamp 지연) — calendar/index.ts, event/[id].tsx
- ✅ Firestore Security Rules list 쿼리 get() 한계: 전 컬렉션(12개) allow read → allow get/list 분리 배포
- ✅ Maestro E2E: test_calendar_a + test_photo_upload PASS
- ✅ P2: security-rules.test.ts — @firebase/rules-unit-testing 3개 실제 테스트
- ✅ P3: 1차 feature 누락 테스트 추가 — signOut.test.ts(BR-S2), subscribeEvents.test.ts(BR-10), upcomingEvents.test.ts(BR-3), MoodHistory.test.tsx(BR-7); BR-3 스펙 위반 수정(90d/5→7d/3)
- ✅ P4: calendar.md 매핑 테이블 이미 완성 상태
- ✅ P5: 루트 PNG 10개 git 추적 제거 + .gitignore 추가

## P3 — 종합 분석 후 발굴한 미추적 작업 (2026-06-12)

### P3-A: 즉시 처리 가능 (코드/문서, 비용 없음)
- [x] **chat 스펙 문서 누락** — `docs/specs/chat.md` 작성 완료. current.md 상태 불일치(experimental→active 고정탭) 수정 완료
- [x] **FRONTEND_RULES 참조 경로 깨짐** — `docs/frontend.md`·`design-system.md` → `docs/_archive/` 경로로 전체 수정 완료
- [x] **console 정책 현실화** — FRONTEND_RULES 조항 수정: debug warn/log는 `__DEV__` 가드, catch 블록 `console.error`는 Sentry 캡처 목적으로 가드 없이 허용. `_layout.tsx:63` 기존 코드가 이미 올바른 패턴
- [x] **invitations TTL 정책** — Firebase 콘솔에서 설정 완료. `invitations.expiresAt` TTL 정책 빌드 중 → 활성화 후 만료 코드 자동 삭제

### P3-B: 운영 진입 전 필수 (비용 없음 or 소액)
- [x] **Firestore PITR** — 7일 보존 활성화 완료
- [x] **Firebase 예산/사용량 알림** — 예산 알림($10) + Firestore 읽기 50,000 알림 완료
- [x] **Sentry release 태깅** — `app/_layout.tsx`에 `release`·`dist` 명시 추가 완료 (Constants 기반 fallback, EAS 빌드 시 플러그인 자동 주입 우선)
- [x] **Sentry 소스맵 업로드** — `app.json` 플러그인 org/project 추가 완료 (giseop/react-native) + `SENTRY_AUTH_TOKEN` EAS Secret 등록 완료
- [x] **구버전 호환 마이그레이션 ADR** — ADR-023 작성 완료 (`docs/decisions.md`)
- [x] **운영 런북** — `docs/runbook.md` 작성 완료 (배포 순서·롤백·모니터링·PITR·예산·Sentry 설정 포함)

### P3-C: 2차 진입 후 (비용 필요 or 아키텍처 작업)
- [ ] **App Check (App Attest)** — 앱 외부 직접 API 호출 차단. Security Rules가 유일한 방어층인 현재 구조 보강. 공개 출시 전 적용
- [ ] **expo-updates OTA** — JS 버그 핫픽스 경로 확보. EAS Update 무료 티어로 충분
- [x] **security-rules 통합 테스트 확대**(11-06·11-15) — 컬렉션당 "타인 차단" 1개씩 추가. 현재 3개뿐인데 rules 352줄이 사실상 백엔드
- [x] **subscribeUnreadCount 정확도**(12-28, 읽은 시각 저장 방식으로 바꿈) — `limit(10)` 후 클라이언트 필터라 10개 초과 시 배지 부정확. 실사용 중 문제되면 서버사이드 카운터로 교체

## 2026-11-04 실기기 설치와 iOS 27 실행 수정

- 무료 개인 개발 서명으로 iPhone 17e(iOS 27.0.1)에 Release 앱을 설치했습니다. 최초 빌드는 UIScene 미적용으로 실행 즉시 종료됐고, scene 기반 시작 설정을 적용한 뒤 사용자가 로그인 화면 표시를 확인했습니다. `plugins/withIosSceneLifecycle.js`가 재생성 시 같은 설정을 적용합니다.
- 재생성 변환 회귀 테스트 2건, 타입 검사와 대상 파일 린트 통과. 최초 실패 로그와 실제 iPhone 로그인 화면을 확인했습니다. 로그인·가입·커플 연결·딥링크·백그라운드·두 기기 동기화는 이번에 확인하지 않았습니다.
- 무료 서명은 기간 만료 시 재설치가 필요하고 원격 푸시는 미지원입니다. 테스트 계정 비밀번호는 여전히 노출된 상태이므로 실사용 데이터에 사용하지 않습니다. Expo SDK 57.0.23 이상의 공식 scene 지원으로 전환할 때 임시 플러그인을 재검토합니다.

## 2026-11-06 커플 해제·재연결 및 데이터 접근 수정 (로컬 검증)

- 해제 후 양쪽 화면을 연결 화면으로 이동하고 끊어진 참조를 정리해 새 커플을 만들 수 있게 수정했다. 기존 기록은 보관하되 새 연결로 옮기지 않으며 일방적인 이전 연결 복원은 막았다. 이전 기록 복원 동의 절차는 미구현이다.
- 이전에 사용된 초대 코드가 이미 삭제된 뒤 재발급에 실패하던 문제, 완료된 연결을 코드 삭제 실패로 실패 처리하던 문제를 수정했다. 동시 초기화, 만료·자기 코드·이미 사용한 코드·정원 초과 등을 검증했다.
- 로그인한 계정이면 다른 커플의 일부 목록을 볼 수 있던 규칙을 수정하고 활성 멤버·현재 연결 ID를 함께 확인한다. 사진 목록 쿼리와 일정 삭제를 바꾸고 필요한 인덱스 두 개를 추가했다. 해제 후 이전 사진·기록 접근도 막는다.
- 분리된 로컬 Firebase 에뮬레이터와 두 시뮬레이터 계정에서 가입·초대·연결·해제·재초대·재연결, 채팅 전송/수신과 일정 생성·상대방 표시·삭제를 확인했다(화면 검증 후 접근 규칙을 추가 강화하여 최종 전체 UI 재검증은 남음). 다른 계정 접근 차단은 에뮬레이터 검증. 단위 252개 통과·1개 건너뜀, 에뮬레이터 통합 52개 통과, 타입·린트 통과. 모든 화면·상황의 완전한 검증은 아니다.
- **2026-11-06 운영 반영**: Firestore·Storage 규칙과 인덱스 설정을 `pair-38a4e`에 배포했고 Release 빌드를 성공해 iPhone 17e에 무선 재설치했다. 사진 인덱스 2개가 READY인 것을 확인했다. 실제 두 계정의 운영 연결·사진 검증은 미실시다. 사용자가 현재 기기 화면 확인을 할 수 없어 새 앱 표시도 미확인이다. 과거 공개된 테스트 계정 삭제/비밀번호 교체는 여전히 필요하다.

## 지금 상태와 나중에 할 일 (2026-11-04 32차)

> 원격 `main` = `0d205d1`, CI(타입·린트, 단위, 에뮬레이터 통합) 통과. 혼자 작업하므로 **브랜치 없이 `main`에서만** 작업하고, 원격과 갈라지면 rebase 대신 merge.

### 이번 세션 완료
- ✅ 색 개편: 흰 바탕·무채색 + 코랄 오렌지(#F2603A) 포인트, 글씨용 `accent.ink`(라이트 #C4421C), 기본 테마 `orange`(저장된 rose 는 v1 마이그레이션), 아이콘·스플래시 재생성
- ✅ 사진 Firestore 저장(ADR-032) 운영 배포, 일정 사진 업로드·원본 보기·삭제, 채팅 이미지, 오늘의 밥 사진 시뮬레이터 확인
- ✅ 화면 확인: 라이트 전 탭·실험 기능 9종, 다크 5개 화면, iPhone 16·17e 크기. 사진 뷰어 다크 모드 아이콘·사진 격자 폭·채팅 이미지 여백 수정(회귀 테스트 3건)
- ✅ 개발 빌드 복구(`d22d0a2`): Xcode 27.2 에서 `expo run:ios` 동작. SDK 56 안에서 Expo 패키지 패치 갱신 + `plugins/withPodsMinDeploymentTarget.js`. 개발 빌드 로그인·홈·채팅·설정 확인
- ✅ 보안: 공개 저장소의 Maestro 플로우 4개에 평문으로 있던 테스트 계정 이메일·비밀번호를 환경 변수(`MAESTRO_TWOWO_*`, `.env.example` 참고)로 교체(`0d205d1`)
- 31차의 ⬜ 중 개발 빌드·시뮬레이터 확인·규칙 배포는 위로 해소. 단위 681건 통과

### 나중에 할 일 (2026-12-28 정리)

끝난 것: 노출된 테스트 계정 차단(11-06), 무료 서명 Release 빌드와 iPhone 17e 설치(11-04), 푸시 없이 무료 운영 유지(11-07), 안 읽은 수 정확도와 `home.md`의 일정 0개 표기(12-28).

**사용자가 직접**
- ⬜ 두 사람의 실제 이메일로 가입하고 연결. 실제 사진과 대화는 테스트 계정에 넣지 않음
- ⬜ 새 앱을 iPhone 17e에 설치해 두 계정 연결·해제·재연결, 기록 파일 저장, 사진 처리 확인(`docs/runbook.md` 8절)

**결정 필요**
- ⬜ 운영 규칙·인덱스 배포 시점
- ⬜ PITR(7일 백업)이 결제 종료 뒤에도 켜져 있는지 콘솔에서 확인

**코드**
- ⬜ [화면 개편](redesign.md)의 남은 묶음. 투표·빙고의 BR↔테스트 매핑과 Maestro 흐름 정리를 포함
- ⬜ App Check, OTA, 기록 파일의 대용량 분할과 자동 복원

### 알려진 제약
- 기존 Cloud Storage 사진은 결제 종료로 열람 불가
- 사진에 앱 차원의 종단 간 암호화는 없다. Firebase 전송·저장 암호화와 보안 규칙을 사용한다. App Check는 아직 적용하지 않았다.
- 무료 한도 초과 시 그날 서비스가 멈추며 요금은 발생하지 않음(결제 계정 닫힘)

## 이전 세션에서 멈춘 곳 (2026-11-03 31차)
- ✅ UI 톤 개편("AI 느낌" 줄이기, 절제된 편집형) — 커밋 6개(2b9f50c~7f19ba1)
  - 토큰: 로즈 채도 낮춤·종이색 배경, radius 4/6/10/14, 그림자 약화, `label`·`hairline`, `SectionHeader` 추가, EmptyState 일러스트 제거
  - 전 화면 UI 이모지·권유형 문구 제거(사용자 입력 내용은 유지), 카드 → 구분선 목록, 일정 유형은 색 점(`useDotColor`)
  - 문구 원칙: `docs/_archive/design-system.md` "화면 문구·장식 원칙"
  - tsc·ESLint 통과, Jest 655 통과(기존 `core/auth/signOut.test.ts` ESM 로드 실패 1건은 개편 전부터 동일)
- ⬜ 시뮬레이터 화면 확인 미실시 — 이 Mac에서 Xcode 라이선스 미동의(`sudo xcodebuild -license`)로 simctl 사용 불가
- ✅ ADR-030 Storage 규칙: `firestore.get()` 멤버십 확인으로 교체, 에뮬레이터 테스트 6건 통과 — ⬜ **실제 배포·IAM 역할 부여 미실시**(runbook 1-2 절차)
- ✅ firestore.rules `couples` get: 멤버 또는 합류 대기(1명) 커플만 허용으로 강화, 통합 테스트 27/27·단위 139/139 통과 — ⬜ **실제 배포 미실시**(runbook 1-2, Storage 규칙과 함께)
- ⬜ 개발 빌드 실패: 현재 Xcode 에서 `expo-modules-jsi` Swift 컴파일 오류(JavaScriptRuntime.swift:219) + Pods 최소 iOS 버전 경고 — Expo SDK 업그레이드 필요, 새 아이콘의 홈 화면 확인 보류
- ✅ 2026-11-04 Firestore·Storage 규칙 운영 배포(pair-38a4e), Storage 서비스 에이전트 IAM 역할 부여. Firestore 읽기(홈 커플 정보)는 새 규칙에서 정상 확인
- ✅ 채팅 이미지·오늘의 밥 사진 업로드가 RN 에서 `uploadBytes` Blob 오류(Creating blobs from 'ArrayBuffer'…)로 실패 → 일정 사진과 같은 REST 업로드(`core/storage` uploadJpegFile)로 통일
- ⚠ **결제 계정 닫힘**: Storage 업로드가 `402 billing account … disabled in state closed` 로 거부됨. Storage 규칙의 실제 동작 확인·사진 기능·Cloud Functions(원격 푸시·30일 유예 정리)는 결제 재활성화 전까지 동작 불가. HARNESS 의 "Blaze 활성화 완료" 표기와 다름
- ✅ ADR-032: 사진을 Cloud Storage 대신 Firestore 에 저장(카드 없이 무료 운영). 썸네일은 data URL 로 부모 문서에, 큰 이미지는 `couples/{id}/photoData` + `fsphoto:` 참조. `core/photos`(encodeJpeg·savePhotoData·resolvePhotoUri·PhotoImage). 일정 사진·채팅·오늘의 밥 저장/표시 교체, 삭제 시 photoData 정리. 단위 140/140·통합 32/32. 2026-11-04 Firestore 규칙 운영 배포 후 시뮬레이터에서 오늘의 밥 사진 저장·표시·삭제 확인(일정 사진·채팅 이미지는 화면 확인 미실시)
- ⬜ Maestro E2E 미실행 — 라벨만 새 문구로 갱신. e2e/10 오늘의 밥 흐름은 개편 전부터 예전 텍스트 입력 방식이라 별도 정리 필요
- ✅ 커밋 훅 복구: `core.hooksPath`가 `.husky`(실행 권한 없는 원본)를 가리켜 무시되던 문제 → `npx husky`로 `.husky/_` 재설정. 타입 오류 커밋 차단 확인. 새 clone 은 `npm install`(prepare) 시 자동 설정
- ⚠ `docs/specs/home.md` 화면 상태 표는 일정 0개면 영역 숨김이라고 하나 코드는 빈 상태 문구 표시(개편 전부터 불일치, 유지)

## 이전 세션에서 멈춘 곳(이전) (2026-06-22 30차)
- ✅ CI ESLint 실패 원인 분석 + 전면 수정 완료 (ADR-031)
  - eslint.config.mjs에 .claude/**·**/*.mjs 무시 추가
  - 미사용 colors 파라미터 3종 제거, btn-energy/mood testID 기반 컨디션 선택, HEX→token 교체
  - CLAUDE.md pre-commit에 `npx eslint . --max-warnings=0` 추가
- ✅ Maestro 두 계정 전체 E2E 완전 재검증 완료 (`e2e_full_a.yaml` / `e2e_full_b.yaml`)
  - Account A (iPhone 16): 45장 → `screenshots/a/`
  - Account B (iPhone 14 Pro): 39장 → `screenshots/b/`
  - 보강: 빙고 보드 생성+셀 체크, 캘린더 운동/데이트 탭, 컨디션 에너지/기분 선택,
    자기전 한마디 아침탭+히스토리, 칭찬 탭 전환, 위시리스트 파트너탭,
    오늘의 밥 슬롯탭→Alert, 고마움 히스토리, 다크모드 토글, 빈 입력 방어
- 다음: TestFlight 준비 또는 추가 기능 개선

## 진행 중인 작업 (시뮬레이터 전용)
> **보류 항목 (비용 발생)**: Apple Developer Program · Firebase Storage Blaze · TestFlight 등. 언급하지 않음.

### ✅ 실험실 탭 (stage-5)
- core/features/: getRegistry / setFeatureEnabled / subscribeFeatureSettings
- app/(tabs)/lab.tsx: experimental 목록 + Switch + 화면 열기
- _layout.tsx: FlaskConical 탭 추가, 사이드바 활성 기능만 표시
- 테스트 8종 green (BR-L1/L2/L3)

### ✅ UI 완성도
- ✅ BingoScreen 로딩 텍스트 → Spinner 교체

### ✅ 캘린더 추가 뷰 (stage-2′)
- ✅ 운동 뷰 (subscribeEventsByType + TypeEventCard)
- ✅ 데이트 뷰 (같은 패턴, 탭 4종: 달력|운동|데이트|사진)

### ✅ 신규 기능 구현 (6종 완료)
- ✅ 자기 전 한 마디 (night-message) — 잘자/아침 메시지 탭, 실시간 동기화
- ✅ 칭찬 저금통 (compliment-jar) — 받은/쓴 탭, 모달 입력
- ✅ 오늘 뭐 먹었어 (daily-food) — 식사타입 4종, 상대/나 섹션
- ✅ 우리가 처음 한 것들 (first-moments) — date ASC 목록, 롱프레스 삭제
- ✅ 선물 위시리스트 (gift-wishlist) — 상대/내 탭, 받았어 토글
- ✅ 오늘의 고마움 (daily-gratitude) — 하루 1회 upsert, 상대방 실시간 구독, 7일 히스토리, 단위테스트 11종
- ✅ 우리의 플레이리스트 (our-playlist) — 노래 추가/삭제/실시간 구독, 기간 태그·메모, FAB+모달, 단위테스트 19종

> **범위 기준: ADR-018** — 1차 MVP 6개(인증·캘린더·컨디션·홈/로컬알림·단순해제·TestFlight 게이트)만 먼저. 투표/빙고/원격푸시/실험실/30일유예/공개출시는 2차.

---
<!-- 새 단계 시작 시 위 내용을 아래 템플릿으로 교체 -->
<!--
## 지금 단계: N단계 — [단계명]
> 상세 계획은 `tasks/stage-N.md` 참고

## 진행 체크
- [ ] (stage-N.md 목표를 복사)

## 이전 세션에서 멈춘 곳
[어디서 멈췄는지, 어떤 파일을 다음에 볼지]

## 다음 단계 예고
[다음에 할 것]
-->
