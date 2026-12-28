# 운영 런북

> 배포·롤백·모니터링 절차의 단일 진실 소스.
> 코드 변경 없이 콘솔/CLI만으로 하는 운영 작업을 기록한다.

## 1. 배포 순서 (반드시 이 순서)

```
1. Firebase 인덱스  →  2. Firestore/Storage Rules  →  3. 앱 빌드 배포
```

인덱스가 Rules보다 먼저여야 한다. Rules 배포와 앱 배포를 동시에 하면 인덱스 빌드 지연으로 쿼리가 실패할 수 있다 (ADR-023).

### 1-1. 인덱스 배포
```bash
firebase deploy --only firestore:indexes
# 콘솔에서 인덱스 상태 "빌드 중 → 사용 설정됨" 확인 후 다음 단계 진행
```

### 1-2. Rules 배포
```bash
# 배포 전 에뮬레이터 테스트 통과 필수
npm run test:integration:local

# 통과 확인 후 배포
firebase deploy --only firestore:rules,storage:rules
```

#### Storage Rules 첫 cross-service 배포 (ADR-030, 한 번만)
`storage.rules` 의 `isMyCouple()` 은 `firestore.get()` 으로 커플 문서를 읽는다. Storage 서비스 에이전트에
**Firebase Rules Firestore Service Agent**(`roles/firebaserules.firestoreServiceAgent`) 역할이 없으면 모든 사진 요청이 거부된다.

```bash
npm run test:integration:local                 # storage-rules.test.ts 포함 통과 확인
firebase deploy --only storage                 # CLI 가 Firestore 접근 권한 부여를 물으면 Yes
```
- 배포 후 앱에서 사진 업로드·보기 1회 확인. 실패하면 GCP 콘솔 IAM 에서 `…@gcp-sa-firebasestorage.iam.gserviceaccount.com` 에 위 역할이 있는지 확인.
- 되돌릴 때는 **규칙을 먼저** 이전 버전으로 배포한 뒤 역할을 제거한다(반대 순서면 요청이 모두 실패).
- 규칙 1회 평가당 Firestore 문서 읽기 1건이 추가되고 Firestore 사용량에 포함된다.

### 1-3. 앱 빌드 (EAS)
```bash
# TestFlight 내부 검증
eas build --platform ios --profile preview

# App Store 제출 (8단계)
eas build --platform ios --profile production
eas submit -p ios
```

> CI가 green인 상태에서만 production 빌드. `.github/workflows/ci.yml` 결과 확인 필수.

---

## 2. 롤백 절차

### Rules 롤백
Firebase Console → Firestore → 규칙 탭 → "게시 기록"에서 이전 버전 선택 → "이 버전으로 규칙 게시".

또는 git으로 이전 버전 복원 후 재배포:
```bash
git show HEAD~1:firestore.rules > firestore.rules
firebase deploy --only firestore:rules
```

### 인덱스 롤백
인덱스 추가는 롤백 불필요 (기존 쿼리에 영향 없음). 인덱스 삭제가 필요하면 `firestore.indexes.json`에서 제거 후 재배포.

### 앱 롤백
TestFlight: App Store Connect → TestFlight → 이전 빌드로 "테스터에게 배포" 전환.
App Store: App Store Connect → "이전 버전으로 복원" (심사 통과된 버전만 가능).

---

## 3. 모니터링 포인트

### Firestore read 급증 감지
- 콘솔: Firebase Console → 사용량 → Firestore → 일별 읽기 그래프
- 원인 1순위: onSnapshot 구독 누수 (해제 안 된 리스너 루프)
- 원인 2순위: 사진탭 range 쿼리 (2년치 전체 — P2 서버 필터 작업 전까지 주의)
- 예산 알림이 울리면 즉시 앱 로그(Sentry) → "subscribeMessages/subscribeEvents" 호출 횟수 확인

### Sentry 에러 모니터링
- `app/_layout.tsx`에 Sentry 초기화됨. `enabled: APP_ENV !== 'development'`
- preview/production 빌드에서만 캡처
- 주요 주시 에러: `[auth] ensureUserDoc/getCoupleId failed` → Firestore 규칙/네트워크 문제
- 소스맵 업로드 확인: Sentry 대시보드 → Issues → 스택트레이스에 파일명·라인 표시 여부

### Security Rules 실패 급증
- Firebase Console → Firestore → 모니터링 → 오류율 (permission-denied 비율)
- 갑작스런 급증 = 규칙 배포 후 버그 가능성 → 즉시 롤백

---

## 4. Firestore PITR (시점 복구) 설정

> **운영 시작 전 1순위**. 버그 있는 삭제 로직 or 잘못된 배포 시 복구 수단.

**설정 방법** (Google Cloud Console):
1. Google Cloud Console → Firestore → 데이터베이스 선택
2. "PITR" 탭 → "사용 설정" 클릭
3. 보존 기간: 7일 (기본값)

**복구 방법**:
```bash
# 특정 시점으로 전체 내보내기
gcloud firestore export gs://your-bucket/backup-name \
  --snapshot-time="2026-06-10T12:00:00Z"

# 특정 컬렉션만
gcloud firestore export gs://your-bucket/backup-name \
  --collection-ids="couples,calendarEvents" \
  --snapshot-time="2026-06-10T12:00:00Z"
```

---

## 5. Firebase 예산/사용량 알림 설정

**Firestore 읽기 예산 알림**:
1. Google Cloud Console → 결제 → 예산 및 알림 → 예산 만들기
2. 범위: Firebase 프로젝트 선택
3. 금액: 월 $10 (무료 할당량 초과 시 조기 경보)
4. 알림 기준: 50% / 90% / 100%

**Firestore 일일 사용량 알림** (읽기 급증 감지):
1. Google Cloud Console → 모니터링 → 알림 정책 만들기
2. 측정항목: `firestore.googleapis.com/document/read_count`
3. 조건: 일별 합계 > 50,000 (Spark 플랜 무료 한도의 10%)
4. 알림 채널: 이메일

---

## 6. Sentry 소스맵 업로드 설정

> `app.json`에 `@sentry/react-native/expo` 플러그인 등록 완료.
> EAS Build 시 자동 업로드되려면 아래 설정 필요.

**1단계: Sentry 프로젝트 정보 확인**
- Sentry Dashboard → Settings → Projects → 프로젝트 선택
- "Organization Slug"와 "Project Slug" 복사

**2단계: `app.json` 플러그인 업데이트** (`사람 확인` 항목 — 슬러그 직접 입력):
```json
["@sentry/react-native/expo", {
  "organization": "your-org-slug",
  "project": "your-project-slug"
}]
```

**3단계: SENTRY_AUTH_TOKEN EAS Secret 설정**:
```bash
# Sentry → Settings → Auth Tokens → Create New Token (project:releases, org:read 권한)
eas secret:create --scope project --name SENTRY_AUTH_TOKEN --value "your-token"
```

**4단계: 소스맵 동작 확인**:
- EAS 빌드 후 앱에서 강제 에러 발생 → Sentry Issues에서 소스 파일명·라인 표시되면 성공

---

## 7. 정기 점검 체크리스트 (월 1회)

- [ ] Firebase 사용량 대시보드 확인 (read/write/storage 추이)
- [ ] Sentry 에러율 확인 (미해결 이슈 없는지)
- [ ] Firestore Security Rules 마지막 배포 날짜 확인
- [ ] invitations 컬렉션 문서 수 확인 (TTL 정상 동작 여부)
- [ ] `firestore.indexes.json`과 실제 콘솔 인덱스 일치 여부

---

## 8. 무료 Apple ID로 실기기 설치 (Apple Developer 가입 전)

> 2026-11-04 iPhone 17e에 Release 빌드 설치·로그인 화면을 확인했다. 2026-11-06에는 연결된 기기에 무선 재설치했다. 7일 경과 후 재설치는 아직 미검증이다.

**제약**: 설치 후 7일이 지나면 앱이 열리지 않아 다시 설치해야 한다(데이터는 Firebase 에 남음). 무료 팀은 푸시 권한(aps-environment)을 쓸 수 없다. 기기마다 Mac 에 직접 연결해야 한다.

**사용자가 직접 할 일 (최초 1회)**
1. iPhone 을 케이블로 Mac 에 연결 → 잠금 해제 → "이 컴퓨터를 신뢰" + 기기 암호
2. Xcode → 설정(Settings) → 계정(Accounts) → `+` → Apple 계정 로그인 (유료 개발자 계정 불필요)
3. 첫 설치 시도 후 iPhone 설정 → 개인정보 보호 및 보안 → **개발자 모드** 켜기(재시동)
4. 설치 후 iPhone 설정 → 일반 → VPN 및 기기 관리 → 개발자 앱 **신뢰**

**빌드·설치 (Mac 없이 동작하도록 Release 구성)**
```bash
# 연결된 기기 확인
xcrun devicectl list devices
# 무료 팀으로 서명해 Release 빌드 설치 (기기 선택·서명 팀은 Xcode 계정 기준)
npx expo run:ios --device --configuration Release
```
- 서명 오류가 푸시 권한 때문이면 무료 설치용으로만 `ios/app/app.entitlements` 의 `aps-environment` 를 빼고 빌드한다(`ios/` 는 git 무시 대상, prebuild 시 다시 생성됨).
- Sentry 소스맵 업로드 단계가 실패하면 `SENTRY_DISABLE_AUTO_UPLOAD=true` 로 빌드한다.
- 7일마다: 기기를 연결하고 위 설치 명령을 다시 실행한다.


## 9. 노출 계정 차단

비밀번호가 공개된 테스트 계정은 재사용하지 않는다. 데이터 삭제와 접근 차단을 구분한다.

1. 공개 이력의 이메일과 Firebase Authentication의 UID를 대조해 대상을 확정한다. 비밀번호·토큰은 로그나 문서에 남기지 않는다.
2. 관리자 권한으로 Firebase Auth 계정을 비활성화하고 refresh token을 폐기한다(`validSince` 갱신).
3. 기존 ID 토큰이 만료되기 전 접근도 막도록 해당 `users/{uid}`의 `accessDisabled`를 true로 설정한다. 이 필드는 관리자 전용이며 다른 사용자 필드를 보존한다.
4. Auth 비활성화와 Firestore 플래그를 다시 읽어 확인한다. Firestore·Storage 규칙의 차단 테스트를 함께 유지한다.
5. 커플·사진·대화는 이 조치에서 삭제하지 않는다. 기기에 이미 내려받은 내용이나 외부로 복사된 데이터는 회수할 수 없다. 별도 발급된 Storage 다운로드 URL의 철회는 이 조치와 다르다.

복구는 노출 원인을 해결한 뒤 별도 승인으로 수행한다. 단순히 플래그만 해제하지 않는다. 정상 실사용 계정은 차단하지 않는다.

참고: [Firebase 세션 폐기](https://firebase.google.com/docs/auth/admin/manage-sessions).


## 10. 계정 탈퇴와 실패 복구

사용자 선택(2026-11-06): 계정만 삭제하고 공유 기록은 보관한다.

- 비밀번호 확인 → 새 인증 토큰 발급 → 연결 해제·프로필/토큰/현재 초대 정리 트랜잭션 → Auth 계정 삭제 순서다.
- 정리 트랜잭션은 users 문서를 `{id, coupleId:null, deletionRequestedAt}`로 교체한다. 기존 토큰의 접근을 막는 최소 표식이며 이메일·닉네임·푸시 토큰은 남기지 않는다. 이 표식을 지우면 오래된 로그인 정보에 대한 차단이 풀릴 수 있으므로 임의 삭제하지 않는다.
- 마지막 단계가 실패하면 앱의 ‘계정 삭제 마무리’에서 재시도한다. 이후 로그인 또는 재실행에서도 마무리 화면으로 이동한다.
- 상대방 계정과 공유 사진·대화·일정은 보관한다. 기존 연결은 양쪽에서 접근할 수 없고 새 연결로 이전하지 않는다. 공유 기록 삭제 문의는 별도 처리하며 자동 삭제를 약속하지 않는다.
- 예약 정리 코드에는 탈퇴 표식이 있는 멤버의 공유 기록을 건너뛰는 보호를 추가했다. 현재 예약 함수는 운영 배포하지 않았으며, 재활성화 전에 보관 정책·경합·복구를 다시 확인한다.
- `npm run test:integration:local`은 Auth·Firestore·Storage 에뮬레이터를 함께 실행한다. 테스트 프로젝트는 demo-coupleapp이며 실계정 삭제는 하지 않는다.

검증 범위: 잘못된 비밀번호 무변경, 정상 인증 계정 삭제 및 재로그인 실패, 서버 정리 원자성, 공유 기록 보존, 이전 토큰 차단, 마지막 단계 실패/재시도, 40일 지난 공유 기록의 예약 정리 제외. 기기 화면 전체와 운영 계정 탈퇴는 별도 검증 대상이다.


## 11. 로컬 에뮬레이터로 앱 화면 보기

로그인 뒤 화면은 운영 계정 대신 이 Mac의 에뮬레이터와 가짜 계정 두 개로 본다. 운영 Firebase에 테스트 계정이나 데이터를 만들지 않는다.

```bash
npm run emulator          # 1) Auth·Firestore·Storage 에뮬레이터 (firebase.emulator.json, 실제 규칙 사용)
npm run emulator:seed     # 2) 가짜 계정 둘과 지어낸 기록. 다시 실행하면 비우고 새로 채운다
npm run start:emulator    # 3) 에뮬레이터에 붙는 개발 서버
```

- 켜지는 조건은 **개발 빌드(`__DEV__`)이면서 `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST`가 있을 때**뿐이다. 배포 빌드는 값이 있어도 무시한다. `.env`에는 적지 않는다.
- 붙었는지는 Metro 기록의 `[firebase] initialized project: demo-coupleapp (emulator …)`로 확인한다. 붙지 못해도 운영 값이 들어 있지 않아 운영 서버로 가지 않는다.
- 가짜 계정의 이메일과 비밀번호는 `scripts/seed-emulator.mjs` 위쪽에 있다.
- 사진은 그때그때 그린 그림이다. 사진다운 화면이 필요하면 `npm run emulator:seed -- --photos <JPG 폴더>`를 쓰고, 그 사진은 저장소에 넣지 않는다.
- 통합 테스트는 자기 에뮬레이터를 비우므로 포트가 다르다: 앱 9098·8085·9198, 테스트 9099·8080·9199.
- 실제 아이폰으로 볼 때는 `firebase.emulator.json`의 세 `host`를 `0.0.0.0`으로 잠시 바꾸고 변수에 이 Mac의 와이파이 주소를 넣는다. 같은 와이파이의 다른 기기도 붙을 수 있으니 확인이 끝나면 되돌린다.
