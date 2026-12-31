# 프론트엔드 룰북 (FRONTEND_RULES)

> **체크 가능한 한 줄 규칙만** 둔다. 코드 예시·전체 표·결정 사유는 디테일 문서에.
> 디테일: `docs/_archive/frontend.md`(패턴/코드) · `docs/_archive/design-system.md`(토큰/컴포넌트) · `docs/decisions.md`(ADR).
> 충돌 시 이 룰북이 디테일 문서보다 우선 (CLAUDE.md SSOT 순서).

## 디자인 / 토큰
- 색·간격·타이포·radius·shadow 는 **`design-system/tokens.ts` 만**. 직접 `'#FFFBF7'`·`padding:16`·`fontSize:14` 금지.
- 새 토큰 필요 시 `docs/_archive/design-system.md` 표 갱신 → 코드 추가 순서.
- 아이콘은 `lucide-react-native` 만 (ADR-013). 밝은 화면과 어두운 화면을 모두 확인한다 (ADR-033).
- 화면마다 주인공 하나. 포인트 색은 "내 차례"와 "새로 온 것", 주요 버튼에만 쓴다 (`docs/specs/redesign.md`).
- 폰트 Pretendard 4종, 굵기까지 `typography.*` 토큰에 묶임 (ADR-011).
- 글자는 `design-system/Text`로만 그린다(린트가 막는다). 한국어를 낱말 가운데서 끊지 않고, 휴대폰의 글자 크기를 두 배까지 따라간다. 자리가 정해진 글자(머리말, 알약, 달력 칸)에는 `tight`를 준다. 글을 적는 칸에는 `maxFontSizeMultiplier={textScale.body}`를 준다.
  → 토큰값·컴포넌트 props·아이콘 매핑·햅틱/애니메이션 표: **`docs/_archive/design-system.md`**

## 화면 필수 — 4가지 UI 상태
- 모든 화면이 **로딩 / 정상 / 빈 / 에러** 4개 모두 처리. 빠뜨리면 PR 거부.
- 첫 진입 로딩 = `Skeleton`, 액션 로딩 = `Spinner`/버튼 `loading`, 빈·오류 = `EmptyState`. 읽기 실패를 빈 상태로 보여 주지 않는다.
  → 컴포넌트 시그니처·권한 거부 처리: **`docs/_archive/frontend.md` 로딩/에러/빈 상태 표**
- **레이아웃은 즉흥 금지** → 해당 스펙(`docs/specs/*.md`)의 "와이어프레임" 섹션을 따른다. 와이어프레임이 레이아웃 진실 소스.

## 네비게이션 (Expo Router)
- 들어갈 수 있는 화면은 상태가 정한다(`core/auth/place.ts`, `app/_layout.tsx`의 `Stack.Protected`, ADR-042). 로그인·연결·끊기가 끝나면 상태만 바꾸고 `router`로 옮기지 않는다. 새 화면을 만들면 어느 묶음에 드는지 `_layout.tsx`에 적는다.
- 여러 상태에서 열리는 화면(약관, 계정 삭제)의 뒤로 가기는 `components/goBack.ts`를 쓴다.
- 이벤트 생성 = modal, 상세 = push. 꺼 둔 기능은 오늘·우리 탭에서 빠지고 탭은 그대로 둔다.
- 에러 바운더리 2단: `app/_layout.tsx`(치명) + `(tabs)/_layout.tsx`(탭 격리). 둘 다 `components/Crashed`를 `ErrorBoundary`로 내보낸다.
- 저장이 끝나고 닫는 화면은 `router.back()`을 바로 부르지 않고 `components/useCloseWhenDone`을 쓴다. 저장하는 사이 밀어서 나갔거나 알림을 눌러 다른 화면이 위에 열렸을 때, 엉뚱한 화면을 닫지 않게 한다. 닫을 화면이 둘이면 같은 파일의 `useClose`를 쓴다.
  → 전체 라우트 트리·진입 분기 코드: **`docs/_archive/frontend.md` 네비게이션 구조**

## 폼
- `react-hook-form` + `zod` 강제 (ADR-012). 스키마는 `core/{도메인}/schema.ts`.
- BR-* 의 길이/포맷 제한은 zod 로 이중 강제.
- 키보드: 폼은 `design-system/FormScroll`에 담는다(누른 칸이 가려지지 않게 올리고, 끌면 키보드가 내려간다). `Sheet`에는 들어 있다. 글 칸이 있는 화면은 `design-system/AboveKeyboard`로 감싼다(린트가 `KeyboardAvoidingView`를 막는다). 모달로 뜨는 화면은 `offset`에 `components/useModalOffset`을 준다(모달은 창보다 낮아 그만큼 덜 올라간다). 키보드 위의 아래쪽 여백은 `useBottomInset`이 뺀다.
- 쌓는 기록처럼 목록에서 시트로 보고 고치는 화면은 `components/records`의 부품을 쓴다.
- 저장·보내기 버튼은 `components/useSubmit.ts`로 만든다. 두 번 눌러도 한 번만 저장하고, 실패하면 입력을 지우지 않고 알리며, 햅틱을 함께 낸다.
- "저장하지 못했어요"라고 한 저장도 나중에 서버에 닿을 수 있다. 그래서 켜고 끄는 버튼은 실패한 뒤 다시 누르면 지금 값을 뒤집지 않고 하려던 값을 다시 보낸다. 고치는 폼은 `components/form/useTried.ts`로 앞에서 저장하려 했던 칸도 함께 적는다.
- 뒤늦게 닿은 것이 구독으로 보이면 저장한 것으로 치고 실패 표시를 거둔다(`components/useDailyText.ts`, 어디 갈까의 후보, 빙고의 판 만들기). 이 휴대폰에서 쓴 것은 서버에 닿기 전에도 구독에 보이므로 `metadata.hasPendingWrites`로 가린다. 새로 만드는 저장을 다시 누르면 그사이 상대가 더한 것(사진, 채운 칸)을 덮지 않는다.
- 같은 칸을 어떤 때는 `updateDoc`으로, 어떤 때는 트랜잭션으로 고치지 않는다. 끊긴 `updateDoc`은 대기열에 남아 있다가 저절로 닿아, 그 뒤에 트랜잭션으로 고친 것을 덮는다.
  → 코드 예시: **`docs/_archive/frontend.md` 폼 처리**

## 데이터 페칭 / 상태
- Firestore 직접 `onSnapshot` 금지 (ADR-014). 기능의 구독 함수는 `listenQuery`/`listenDoc`으로 만들고, 화면은 `useLive`(실시간)·`usePages`(나눠 읽기)로 쓴다. 셋 다 `core/firestore-hooks/`에 있고 아직 모름·비어 있음·읽지 못함을 구분한다. 읽지 못하는 기록이 하나 섞여 있으면 그것만 빼고 넘긴다.
- 한 번 읽기는 `getDocsFromServer`로 한다. `getDocs`는 인터넷이 없으면 실패하지 않고 빈 결과를 돌려줘 "없음"으로 보인다(린트가 막는다). 끊긴 동안 읽지 못한 것은 `useBackOnline`으로 다시 읽는다. 연결을 한순간 놓치면 Firestore가 다시 해 보지 않고 바로 실패하므로, 여러 번 이어 읽거나 화면에 보여 줄 읽기는 `steadily`(`core/utils/firestore.ts`)로 감싼다. `usePages`에는 둘 다 들어 있다. 많이 읽고 바로 버리는 기록 내보내기만 `liteDb`와 `firebase/firestore/lite`로 읽는다(ADR-050).
- 읽은 값을 보고 고치는 일은 `runTransaction`이 아니라 `core/utils/transact.ts`로 한다(린트가 막는다). 두 사람이 같은 순간에 누르면 늦은 쪽이 거절되기 때문이다(ADR-047). 새로 만들면 `__tests__/integration/at-once.test.ts`에 둘이 함께 누르는 시험을 더한다.
- 같은 화면에서 같은 쿼리 중복 구독 금지 → 부모에서 한 번 구독, props 하향.
- Zustand store **4개만** (`auth`/`couple`/`ui`/`feature`). 지금은 `auth`와 `device`(이 휴대폰에만 두는 설정. `ui` 자리) 둘만 쓴다. 서버 상태 store 저장 금지. 새 store 추가 전 사용자 확인.
  → 훅 코드·store 책임/영속화 표: **`docs/_archive/frontend.md` 데이터 페칭 훅 / Zustand**

## 인터랙션
- 낙관적 업데이트 = **토글류만** (하트/빙고 칸/쓰는 기능). 저장하지 못하면 되돌리고 알린다. 이벤트 CRUD·사진 업로드·둘다좋아 투표는 NO.
- 당겨서 새로고침은 두지 않는다. 실시간 구독으로 갱신하고, 읽기에 실패하면 그 자리에 "다시 시도"를 둔다 (ADR-033).
- 길게 눌러 지우는 숨은 동작을 두지 않는다. 항목을 누르면 시트에 고치기와 지우기가 나온다.
- 햅틱: `docs/specs/redesign.md`의 표대로 `design-system/haptics.ts`만 부른다. 스크롤·입력 중·화면 이동에는 금지.
- 화면을 바꾸지 않는 일의 짧은 알림("복사했어요")은 `components/useNote.ts`로 잠깐 띄운다. 소리로 읽을 때도 들린다. 저장·보내기 실패처럼 되돌릴 일이 있는 것은 그 자리에 남긴다.
- 자판이 떠 있을 때 시스템 창(메뉴·사진 고르기)을 열려면 자판이 다 내려간 뒤에 연다. 함께 열면 돌아올 때 자판이 다시 올라온다. 사진은 `core/photos/pick.ts`가 이미 그렇게 한다.
- 큰 사진은 `components/LargePhoto`나 `PhotoViewer`로 그린다. 흐린 썸네일과 큰 사진을 한 `Image`에서 바꿔 끼우지 않고 겹쳐 그린다(흐리게 만드는 일이 늦게 끝나 또렷한 사진을 덮는다).
- 애니메이션: 마이크로(≤200ms) = Reanimated. 입력 막는 애니메이션 금지. 자리를 옮기는 것에 React Native의 `Animated`(네이티브 드라이버)를 쓰지 않는다. 움직이는 사이에 다시 그리면 화면 밖에 남는 일이 있었다(`design-system/Sheet.tsx`).
- 글 칸이 있는 `Sheet`를 스크롤이나 목록 안에 두면 그 스크롤에 `keyboardShouldPersistTaps="handled"`를 준다. 시트는 따로 뜬 창이어도 React에서는 그 안에 있어서, 자판이 떠 있는 동안의 첫 누름을 바깥 스크롤이 가져가 자판만 내린다. 저장을 두 번 눌러야 하고 끌어내려도 닫히지 않는다. 화면 테스트의 `tap`이 이것을 잡는다.
- `Modal` 안에서 끌기를 받는 것은 누르는 순간 나선다(`onStartShouldSetPanResponder`). `Modal`이 누름을 먼저 차지하므로 움직인 뒤에 나서면 차례가 오지 않는다.
  → 낙관적/햅틱/애니메이션 상세 표: **`docs/_archive/frontend.md` · `docs/_archive/design-system.md`**

## Android (ADR-048)
두 휴대폰이 같은 코드를 쓴다. 다르게 해야 하면 `Platform.OS`로 가르고 iOS 쪽 값은 그대로 둔다. 테스트는 `jest.replaceProperty(Platform, 'OS', 'android')`로 한다.
- 화면의 맨 바깥은 `design-system/SafeArea`로 감싼다(린트가 `SafeAreaView`를 막는다). 라이브러리의 것은 Android에서 한 번 그린 뒤에 자리를 비워 머리말이 튄다.
- 사진은 `design-system/Picture`로 그린다(린트가 `Image`를 막는다). 그대로 쓰면 Android가 한 장마다 0.3초에 걸쳐 천천히 나타내 목록이 느려 보인다.
- 알림창은 `core/utils/alert.ts`의 `showAlert`로 띄운다(린트가 `Alert`를 막는다). 단추는 셋까지만 나온다. 셋이 넘으면 `Sheet`를 쓴다.
- 앞 단계로 돌아가는 머리말의 뒤로는 휴대폰의 뒤로 가기로도 되어야 한다. 가입 흐름은 `StepFrame`이, 시트와 사진 보기는 `Modal`의 `onRequestClose`가 한다.
- 날짜와 시각은 줄을 눌러 연다. Android의 고르기는 화면 위에 뜨는 창이라, 펼쳐 둔 채 그리면 들어가자마자 열린다.
- 글을 적는 칸에는 `paddingHorizontal`을 적는다. 적지 않으면 Android가 4dp쯤 넣어 옆의 글과 어긋난다.
- 테두리가 생겼다 없어지는 칸은 처음 모양에 `borderWidth: 0`을 적는다. 적지 않으면 Android에서 테두리가 없어질 때 `overflow: 'hidden'` 안의 그림이 함께 사라진다.
- 테두리 있는 칸에 사진을 꽉 채울 때는 오른쪽과 아래로 1씩 넘겨 자르게 한다. 딱 맞추면 Android에서 흰 실선이 보인다.
- 글자색을 `transparent`로 두어 숨기지 않는다. Android는 검게 그린다.
- 글자 사이를 띄우는 `letterSpacing`은 폭이 글에 맞춰지는 자리에 쓰지 않는다. Android가 폭을 모자라게 재서, 자리가 있어도 마지막 낱말이 다음 줄로 떨어진다(화면 밀도 3배에서 여덟 문구 가운데 하나).
- `accessibilityLabel`을 주었다가 빼지 않는다. Android는 앞의 말을 계속 읽는다.
- 영문만 받는 칸의 `keyboardType`은 iOS에서 `ascii-capable`, Android에서 `visible-password`다. Android에서 `secureTextEntry`와 같은 순간에 바꾸면 둘 다 풀린다(`components/form/PasswordInput.tsx`).
- 옆으로 한 장씩 넘기는 목록에는 `components/useStayOnPage.ts`를 함께 쓴다. Android의 가로 목록은 끝 장이 없어져도 빈 자리에 머문다.
- Android로 그린 한국어는 테스트에서 `getByText`가 아니라 `getByLabelText`로 찾는다. `Text`가 낱말 안에 보이지 않는 이음표를 넣는다.
- 달력·시계·확인 창과 커서의 색은 `app.json`의 `withAndroidSystemColors`에 있다. `text.primary`를 바꾸면 함께 바꾼다(테스트가 잡는다).

## 권한 / 알림 / 오프라인 / 텍스트 / 로그
- 권한: 시스템 다이얼로그 직행 금지 → rationale 먼저 설명. 거부 시 자동 재요청 X, "설정 열기" CTA 1회.
- 알림: 부품은 `core/notifications/expo.ts`로만 쓴다(린트가 `expo-notifications`를 막는다). 그대로 쓰면 예전 앱이 남긴 푸시 토큰 등록을 비우기 전에 불려 토큰이 Expo 서버로 나간다.
- 오프라인: `design-system/OfflineStrip`이 머리말(`ScreenHeader`·`TabHeader`) 바로 아래에 띠로 나온다. 제목과 버튼을 덮지 않는다. 머리말을 직접 그리는 화면은 그 아래에 띠를 넣는다. 읽기는 Firestore 캐시로 안 멈춤.
- 텍스트: 1차 한국어만, i18n 라이브러리 미사용 (도입 시 ADR 추가). "~요" 말투로 쓰고, "상대방" 대신 닉네임으로 부른다.
- 로그: debug용 `console.log`/`console.warn` 은 `__DEV__` 가드 필수. `console.error` 는 catch 블록 한정으로 가드 없이 허용 — Sentry 가 프로덕션 에러 로그를 캡처한다.
  → 권한 rationale 문구 표·라우팅 가드 패턴: **`docs/_archive/frontend.md`**

## 자동 점검 (PR/커밋 전 grep)
- [ ] 직접 HEX/숫자 (토큰 우회) 없음
- [ ] 4가지 UI 상태 누락 없음
- [ ] `onSnapshot` 직접 호출 없음
- [ ] `features/` 끼리 직접 import 없음
