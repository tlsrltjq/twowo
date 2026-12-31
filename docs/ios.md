# 아이폰으로 만들고, 시험하고, 출시하기

> 2026-12-29에 Windows PC에서 썼다. 안드로이드에서 한 일을 Mac에서 아이폰에도 똑같이 하려는 문서이고, [안드로이드 문서](android.md)와 짝이다.
> 2026-12-30까지 Mac에서 [전체 확인표](#전체-확인표)의 1~9번을 모두 했고, 2026-12-31에 운영 서버에 규칙과 인덱스를 올린 뒤 실제 아이폰 두 대에 깔았다. **남은 것은 실제 아이폰에서만 볼 수 있는 몇 가지와 스토어다.**
> PC에서는 아이폰 앱을 만들거나 켤 수 없다. 그래서 명령과 단계마다 어디까지 확인했는지 표시했다.

| 표시 | 뜻 |
| --- | --- |
| **해 봄** | Mac에서 돌린 기록이 저장소에 있다. 괄호나 링크가 그 기록이다 |
| **확인 전** | 코드나 공식 문서를 보고 적었다. Mac에서 돌려 보지 않았다. 다르게 나오면 이 문서를 고친다 |

- [Mac 세션에 처음 붙여 넣을 글](#mac-세션에-처음-붙여-넣을-글)
- [전체 확인표](#전체-확인표)
- [준비물](#준비물)
- [안드로이드에서 한 일과 아이폰에서 할 일](#안드로이드에서-한-일과-아이폰에서-할-일)
- [가짜 서버로 화면 보기](#가짜-서버로-화면-보기)
- [꼭 볼 것](#꼭-볼-것)
- [출시용 앱 만들기](#출시용-앱-만들기)
- [출시용 앱 확인하기](#출시용-앱-확인하기)
- [속도](#속도)
- [실제 아이폰에서만 알 수 있는 것](#실제-아이폰에서만-알-수-있는-것)
- [운영 서버가 먼저](#운영-서버가-먼저)
- [앱스토어까지 갈 때](#앱스토어까지-갈-때)
- [Mac에서 고칠 것](#mac에서-고칠-것)
- [결과 적는 곳](#결과-적는-곳)
- [막힐 때](#막힐-때)

애플 계정과 비용, 나눠 쓰는 방법 고르기, TestFlight와 앱스토어의 공통 요건, 화면 사진 규격은 개인 허브의 `handoff-2026-12-29-iphone-release`에 있다. 여기에는 이 앱에서 달라지는 것만 적는다. 그 글이 없어도 [전체 확인표](#전체-확인표)의 9번까지는 이 문서만으로 할 수 있다.

## Mac 세션에 처음 붙여 넣을 글

```text
AGENTS.md와 docs/ios.md를 읽고, docs/ios.md의 "전체 확인표"에서 비어 있는 칸을 위에서부터 차례로 해 줘.

- docs/ios.md가 없으면 멈추고 나에게 PC에서 git push 했는지 물어봐.
- 가짜 서버와 지어낸 계정만 써. 운영 서버(pair-38a4e)에 로그인, 가입, 배포는 하지 마.
- 운영 배포, git push, 새 패키지, .env와 환경 변수, 실제 아이폰에 설치하기, Apple·Expo 계정이 드는 일은 먼저 나에게 물어봐.
- 단계마다 "통과" 기준으로만 체크해. 해 보지 않은 것은 통과로 적지 마.
- "확인 전" 명령이 다르게 나오면 docs/ios.md를 고쳐 줘.
- 결과는 docs/ios.md의 "결과 적는 곳"에 날짜, 커밋, 기기와 함께 적고 한 단계가 끝날 때마다 커밋해. push는 내가 해.
- 고칠 것을 찾으면 재현하는 테스트부터 쓰고 고쳐. 안드로이드도 같은 코드를 쓰니까 안드로이드에서 다시 볼 것을 적어 줘.
- 보고는 한국어로, 쉬운 말로, 짧게.
```

## 전체 확인표

빈칸을 위에서부터 한다. 자세한 명령과 기준은 링크에 있다. 1~9번은 2026-12-30에 `e5a862b`까지의 코드로 Mac의 시뮬레이터에서 했다. 찾아 고친 것은 [결과 적는 곳](#결과-적는-곳)에 모았다.

- [x] 안드로이드에 맞춘 뒤의 모든 화면을 시뮬레이터에서 보기 — [본 것](../tasks/screens-checked.md#iphone에서-다시-본-것)
- [x] 출시용 앱을 시뮬레이터용으로 만들어 점검하고 속도 재기 — [본 것](../tasks/screens-checked.md#iphone-출시용-앱)
- [x] 1. [준비물](#준비물): 코드, 도구, 자동 검사, `ios/`
- [x] 2. [자동 흐름 아홉 개](#자동-흐름-아홉-개): 사진 보관이 들어간 코드로 다시. 개발용 앱 9/9
- [x] 3. [사진 보관](#사진-보관): 다시 켜도 받지 않는지, 지워야 할 때 지워지는지, 다른 곳에 남은 사진이 없는지. 하나를 찾아 고침
- [x] 4. [사진이 나오는 화면과 남은 네 가지](#화면-확인표)
- [x] 5. [Mac에서 고칠 것](#mac에서-고칠-것) 1번과 2번: 천천히 누른 탭, 서버의 답이 파일로 남는지. 둘 다 아이폰에도 있어서 고침
- [x] 6. [시험용 앱](#시험용-앱)을 지금 코드로 다시 만들어 2번과 3번을 한 번 더. 자동 흐름 9/9
- [x] 7. [출시용 앱 확인하기](#출시용-앱-확인하기): 지금 코드로 만든 앱의 이름표, 권한 문구, 개인정보 파일, 주소와 비밀값, 크기. 내 팀의 서명은 11번에서 봄
- [x] 8. [속도](#속도): 비어 있던 세 줄을 재서 적음
- [x] 9. `docs/ios.md`, `tasks/current.md`, `CHANGELOG.md` 고치고 커밋
- [x] 10. [운영 서버에 규칙과 인덱스 올리기](#운영-서버가-먼저). 2026-12-31에 사용자가 정해서 함
- [ ] 11. **사용자와 함께** — 실제 아이폰에 설치하고 [아이폰에서만 알 수 있는 것](#실제-아이폰에서만-알-수-있는-것) 보기. 2026-12-31에 두 대에 깔고 로그인과 주고받기까지 봄. 카메라, 기록 내보내기, 알림, 화면 읽기는 아직
- [ ] 12. **사용자가 정함** — TestFlight나 [앱스토어까지 갈지](#앱스토어까지-갈-때)

## 준비물

### 코드

**해 봄** — 2026-12-30.

```bash
git switch main
git pull --ff-only
git log --oneline e5a862b..HEAD -- app components core design-system features app.json plugins | cat
```

- **나와야 하는 것**: `e5a862b`는 아이폰에서 마지막으로 본 코드다. 셋째 줄이 비어 있으면 그 뒤로 바뀐 것이 없다.
- **통과**: 비어 있거나, 나온 커밋이 바꾼 화면을 [화면 확인표](#화면-확인표)에 더해 함께 본다.
- **안 되면**: 갈라졌다고 나오면 rebase하지 않고 `git pull --no-rebase`로 합친다. PC에서 한 일이 보이지 않으면 멈추고 사용자에게 PC에서 `git push`해 달라고 한다.

### 도구

**해 봄** — 2026-12-30. macOS 27.3.1, Xcode 27.3, Node 24.16, Java 21, Firebase CLI 15.19, CocoaPods 1.16, Maestro 2.6.

```bash
sw_vers -productVersion; xcodebuild -version; xcrun simctl list runtimes; node -v; java -version; firebase --version; pod --version; maestro --version
```

| 무엇 | 통과로 보는 것 | 안 되면 |
| --- | --- | --- |
| Xcode | 27 이상. 2026-12-29에 쓴 시뮬레이터는 iOS 26.5와 27.3이다. [2027년 4월부터는 iOS 27 SDK로 만든 앱만](https://developer.apple.com/app-store/submitting/) 앱스토어에 올릴 수 있다 | App Store에서 올리고 `sudo xcodebuild -license`에 동의한다(사용자) |
| 시뮬레이터 | iPhone 17e, iPhone 16, iPhone SE(3세대), iPhone 17 Pro Max | Xcode의 Settings → Components에서 받는다 |
| Node | 20.19.4 이상의 20, 22.13 이상의 22, 24.3 이상의 24, 25 이상(`react-native`의 조건). CI는 20 | 쓰던 방법(nvm, Homebrew)으로 올린다. 새로 까는 것은 사용자에게 묻는다 |
| Java | 21 이상. 가짜 서버가 쓴다 | `firebase-tools` 16부터는 Java 25가 필요하다. 21이면 `npx firebase-tools@15`를 쓴다 |
| Firebase CLI | 버전이 나온다 | 위와 같다. 컴퓨터에 새로 까는 것은 사용자에게 묻는다 |
| CocoaPods, Maestro | 버전이 나온다 | 위와 같다 |

### 의존성과 자동 검사

**해 봄** — 2026-12-30, Mac에서.

```bash
npm ci
npx tsc --noEmit && npx eslint . --max-warnings=0
npm test
npm run test:integration:local
npm run check:release
```

- **나와야 하는 것**(2026-12-30): 단위·화면 999개(건너뜀 1), 통합 252개, `ios 배포용 묶음에 알려진 문제가 없습니다.`와 `android 배포용 …`.
- **통과**: 실패가 0이다. 수가 더 많은 것은 괜찮다.
- **안 되면**: 통합 테스트는 가짜 서버가 어긋난 답을 보내면 두 번까지 스스로 다시 돌린다([테스트 룰북](../TEST_STRATEGY.md)). 앞선 실패가 기록에 보여도 마지막 줄의 실패가 0이면 통과다. 포트를 탓하면 9099, 8080, 9199를 쓰는 다른 가짜 서버를 끈다. 앱의 가짜 서버(9098, 8085, 9198)와는 함께 켜도 된다.

### `ios/` 다시 만들기

`ios/`는 git에 없고 `app.json`과 `plugins/`에서 만들어진다. 아이폰의 설정은 2026-12-30에 두 번 바뀌었다: 개인정보 파일의 까닭(`fd7c178`)과 서버의 답을 파일로 적지 않게 하는 것(`b7be13c`). 아래 첫 줄이 `1`과 `2`를 내면 그 뒤에 만든 것이니 둘째 줄을 건너뛰고 앱만 다시 빌드한다. 0이거나 파일이 없으면 처음부터 다시 만든다. 하지 않으면 예전 설정으로 빌드된다.

```bash
grep -c E174.1 ios/app/PrivacyInfo.xcprivacy; grep -c URLCache ios/app/AppDelegate.swift
npx expo prebuild -p ios --clean --no-install
npx expo run:ios --device "iPhone 17e" --no-bundler
npx expo run:ios --device "iPhone 16" --no-bundler
```

- **나와야 하는 것**: `ios/app.xcworkspace`가 생기고, 두 시뮬레이터에 "둘다좋아" 아이콘이 생긴다. 첫 빌드는 오래 걸린다.
- **통과**: 두 번 모두 오류 없이 끝난다. 앱은 아직 열어도 개발 서버가 없어 빨간 화면이 나오는 것이 맞다.
- **안 되면**: [막힐 때](#막힐-때)의 앞 네 줄을 본다.
- `--clean`은 `ios/`를 지우고 새로 만든다. 손으로 고친 것(무료 서명 때 뺀 `aps-environment`, Xcode에서 고른 팀)도 사라진다.
- 가장 낮은 지원 버전은 iOS 16.4다. 그 버전에서는 아직 보지 않았다.

## 안드로이드에서 한 일과 아이폰에서 할 일

이번에 안드로이드에서 한 일을 빠짐없이 옮겼다. 아이폰 쪽은 다섯으로 나눴다.

| 표시 | 뜻 |
| --- | --- |
| **있음** | 아이폰에 이미 있다. 괄호가 근거다 |
| **봄** | 두 휴대폰이 함께 쓰는 코드를 고친 뒤, 2026-12-29 밤과 12-30 새벽에 Mac에서 다시 봤다([본 것](../tasks/screens-checked.md#iphone에서-다시-본-것)) |
| **다시 볼 것** | 함께 쓰는 코드를 고쳤는데 화면으로 본 기록이 없다 |
| **새로** | 아이폰에서는 아직 하지 않았다 |
| **없음** | 안드로이드에만 있는 일이다 |

### 만들기와 설정

| 안드로이드에서 한 일 | 아이폰 | 할 일이나 확인하는 법 |
| --- | --- | --- |
| 출시용 파일(AAB, APK)을 만드는 설정 | **있음** (2026-11-04, 11-06에 실제 아이폰에, 12-30에 시뮬레이터에 Release를 깔았다) | [출시용 앱 만들기](#출시용-앱-만들기) |
| 서명 정보를 저장소 밖에서 읽기 | **있음** (Xcode가 키체인에 둔다) | 팀 번호를 커밋하지 않는다 |
| 쓰지 않는 자바·코틀린 코드 빼기(R8) | **없음** | 출시용은 Xcode가 스스로 줄인다. 크기만 [잰다](#출시용-앱-확인하기) |
| 자바스크립트는 줄이지 않기(ADR-045) | **있음** (React Native의 Xcode 스크립트가 `--minify false`로 묶는다) | `npm run check:release`가 두 휴대폰의 묶음을 모두 본다 |
| 쓰지 않는 권한 빼기(사진첩, 마이크, 다른 앱 위에 그리기) | **봄** (`app.json`) | 카메라, 사진 저장, 사진 고르기 셋뿐이다 |
| 휴대폰 백업에서 빼기(`allowBackup`) | **있음** (남긴 사진은 [백업되지 않는 `Library/Caches`](https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/FileSystemProgrammingGuide/FileSystemOverview/FileSystemOverview.html)에, 로그인 정보와 이름은 스스로 백업에서 빠지는 AsyncStorage에 있다) | 할 일 없음 |
| 알림 아이콘, 한 가지 색 아이콘 | **없음** | 아이폰은 앱 아이콘을 쓴다 |
| 달력·시계·확인 창의 색, 화면 아래 단추 뒤의 띠 | **없음** | 아이폰은 시스템이 그린다. 어두운 화면에서도 날짜와 시각 고르기가 잘 읽힌다 |
| 서버의 답을 파일로 적어 두던 것 막기(`withAndroidNoHttpCache`) | **봄**, 고침 (`withIosNoHttpCache`, `b7be13c`) | 아이폰에도 같은 문제가 있었다. [고친 것 2번](#2-서버의-답이-파일로-남음) |
| 가짜 기록 채우기와 통합 테스트를 Windows에서도, 배포용 묶음 검사에 안드로이드 더하기 | **봄** | `npm run demo`, 통합 테스트, `npm run check:release`가 예전처럼 돈다 |

### 화면

| 안드로이드에서 찾아 고친 것 | 아이폰 | 확인하는 법 |
| --- | --- | --- |
| 자판이 글 칸을 가리거나, 내려간 뒤 아래가 빔 | **봄** (`AboveKeyboard`, `useSheetKeyboard`) | 글을 적는 화면 열세 곳. 가리는 곳도, 내려간 뒤의 빈자리도 없다 |
| 화면을 열 때 머리말이 시계와 겹쳤다가 내려옴 | **봄** (`SafeArea`) | 머리말과 맨 아래 단추가 예전과 같다 |
| 한국어가 낱말 가운데서 끊기고 굵은 제목이 다른 글꼴로 나옴 | **있음** (`lineBreakStrategyIOS="hangul-word"`), 부품은 **봄** (`Text`) | 줄이 바뀌는 자리와 굵기가 예전과 같다 |
| 짧은 제목이 자리가 넉넉한데 두 줄이 됨 | **봄** (`Text`, `tokens.ts`) | 예전과 같다. 아이폰의 글자 간격은 그대로 두었다 |
| 사진을 고를 때 단추 하나가 빠짐 | **봄** (`pick.ts`) | 시스템 메뉴가 예전처럼 나온다 |
| 확인 창의 단추가 영어로 나오고 뒤로 가기로 닫히지 않음 | **봄** (`showAlert`) | 시스템 창이 예전처럼 나온다. 로그아웃의 "취소"만 다른 창과 같은 "그만두기"로 맞췄다(`944a694`) |
| 뒤로 가기가 가입의 앞 단계로 가지 않고 화면째 닫음 | **봄** | 아이폰은 왼쪽 끝을 미는 것이 뒤로 가기다. 앞 화면으로 가거나 그 자리에 머문다. [본 것](#화면-확인표) |
| 마지막 사진을 지우면 검은 화면이 남음 | **봄** (`useStayOnPage`) | 크게 보기와 일정 위쪽에서 앞 사진이 나온다 |
| 코드 칸에 숨긴 글자가 비침, 비밀번호를 보이게 하면 한글 자판이 나옴 | **봄** (`CodeInput`, `PasswordInput`) | 글자가 겹치지 않고, 눈 모양을 눌러도 영문 자판이다 |
| 사귄 날 화면에 들어가자마자 달력 창이 뜸 | **봄** (`SinceForm`) | 달력이 펼쳐져 있다. 가장 작은 폰에서 아래가 가려 간격을 줄였다(`a14dffc`) |
| 달력·빙고 칸의 사진이 사라지거나 흰 금이 보임 | **봄** (`MonthGrid`, `Board`) | 가장자리가 예전과 같다 |
| 지도 앱이 없으면 장소를 눌러도 아무 말이 없음 | **봄** (`showAlert`) | Apple 지도가 열린다. 지도 앱을 지운 아이폰은 보지 않았다 |
| 사진이 한 장마다 0.3초에 걸쳐 천천히 나타남 | **없음** (안드로이드에만 있는 효과), 부품은 **봄** (`Picture`) | 사진이 나오는 모든 곳에서 그대로 나온다 |
| 탭을 0.5초 넘게 천천히 누르면 아무 일도 없음 | **봄**, 고침 (`88a09ad`) | 아이폰에도 같은 문제가 있었다. [고친 것 1번](#1-천천히-누른-탭이-바뀌지-않음) |
| 좁은 화면(360dp), 펼친 폴더블, 글자 크게, 어둡게 | **있음** ([본 화면 목록](../tasks/screens-checked.md): iPhone SE, 17e, 17 Pro Max) | 어둡게, 가장 큰 글씨, iPhone SE는 12-29 밤에 한 번 더 봤다 |

### 기능과 속도

| 안드로이드에서 한 일 | 아이폰 | 확인하는 법 |
| --- | --- | --- |
| 한 번 받은 사진을 휴대폰에 남기고 다시 받지 않기(ADR-049) | **봄** | [사진 보관](#사진-보관) |
| 사진을 고르고 찍고 줄이며 쌓이던 사본 지우기 | **봄**, 더 고침 (`e5a862b`) | 아이폰은 프로필 사진의 원본이 다른 폴더에 남아 있었다. [사진 보관](#사진-보관) |
| 기록 내보내기: 고른 폴더에 저장, 남은 자리를 미리 재기, Android 10의 다운로드 폴더 | **없음** (아이폰은 공유 창) | |
| 기록 내보내기: 사진을 스무 장씩 함께 읽기 | **봄** | [기록 내보내기](#기록-내보내기) |
| 기록 내보내기: 사진이 많아도 되게 파일에 조금씩 이어 쓰기(2026-12-30) | **봄**, 더 고침 | 사진이 아주 많으면 앱이 꺼지던 것과 공유 창 뒤에 멈추던 것을 고치고, 읽은 것이 메모리에 남지 않게 했다(ADR-050). [기록 내보내기](#기록-내보내기) |
| 알림을 "일정"과 "오늘 할 것"으로 나누기 | **없음** (아이폰의 알림 설정은 앱마다 하나) | |
| 늦게 울리는 알림이 앱을 열면 사라짐 | **봄** (`core/notifications`) | [알림](#알림). 아이폰은 정한 시각에 울린다 |
| 켤 때 "오늘 할 것"을 다른 것과 함께 읽기 | **봄** (`useTodos`) | 깜빡이지 않는다. 맨 위에 모르는 이름이 스치던 것을 찾아 고쳤다(`49ee3d5`) |
| 지난 사진 묶음을 한꺼번에 묻기 | **봄** (`core/album/bundles.ts`) | 묶음 여덟 개가 모두 있고 옆으로 넘어간다 |

### 확인한 것

| 안드로이드에서 확인한 것 | 아이폰 |
| --- | --- |
| 모든 화면을 가짜 서버로 보기 | **있음** (2026-12-29 밤). [사진이 나오는 화면](#화면-확인표)은 12-30에 다시 봤다 |
| 가입, 연결, 끊기, 되돌리기, 계정 삭제 | **있음** ([두 계정 검증 기록](two-account-qa.md)의 2026-12-29). 사진 파일도 [지워진다](#사진-보관) |
| 출시용 파일의 서명, 권한, 크기 | **있음** (시뮬레이터용, 2026-12-30). 서명은 **새로** — [출시용 앱 확인하기](#출시용-앱-확인하기) |
| 화면 녹화로 속도 재기 | **있음** (시뮬레이터, 2026-12-30). 실제 아이폰은 **새로** — [속도](#속도) |
| 앱 폴더를 통째로 훑어 남은 사진 찾기 | **있음** (2026-12-30) — [사진 보관](#사진-보관) |

## 가짜 서버로 화면 보기

운영 서버 대신 이 Mac의 가짜 서버와 지어낸 계정으로 본다. 계정의 이메일과 비밀번호는 `scripts/seed-emulator.mjs` 위쪽에 있다.

### 한 대, 두 대

**해 봄** — 2026-12-29 밤, 안드로이드에 맞춘 뒤의 코드로.

```bash
npm run demo              # iPhone 17e 한 대
npm run demo -- --two     # iPhone 16까지 두 대. 앞의 것을 Ctrl+C로 끄고 한다
```

- **나와야 하는 것**: 가짜 서버, 지어낸 기록, 개발 서버, 시뮬레이터가 차례로 켜지고 앱이 열린다. 1~2분 걸린다. 이 창의 기록에 `[firebase] initialized project: demo-coupleapp`이 나온다.
- **통과**: "이미 계정이 있어요"로 하늘 계정에 들어가면 오늘 탭에 커버 사진과 일정이 나온다. 두 대일 때는 iPhone 16에 바다 계정으로 들어가, 한쪽에서 보낸 말이 다른 쪽에 바로 나온다.
- **안 되면**: 스크립트가 까닭과 할 일을 한국어로 알려 준다. "앱이 없습니다"면 [`ios/` 다시 만들기](#ios-다시-만들기)의 빌드를 그 시뮬레이터에 한다. "8081 포트"면 다른 앱의 개발 서버를 끈다.

### 자동 흐름 아홉 개

**해 봄** — 2026-12-30에 개발용 앱(`88a09ad`)과 시험용 앱(`e5a862b`)으로 9/9, 4분 30초쯤([기록](../tasks/screens-checked.md#되풀이할-수-있는-흐름-아홉-개)). `npm run demo`를 켜 둔 창은 그대로 두고 다른 창에서 돌린다. 시작할 때 기록을 비우고 새로 채운다.

```bash
xcrun simctl list devices booted        # 켜져 있는 시뮬레이터의 UDID
npm run e2e -- --device <UDID>
```

- **나와야 하는 것**: 아홉 줄(`1-start`부터 `9-disconnect`까지)과 `9/9 Flows Passed`.
- **통과**: 9/9.
- **안 되면**: 하나가 실패해도 나머지는 이어서 돈다. 실패한 것만 `maestro test .maestro/6-chat.yaml`처럼 다시 돌려 본다. `App crashed or stopped`인데 `~/Library/Logs/DiagnosticReports`에 새 기록이 없으면, 앱이 뜨기 전에 도구가 먼저 물은 것이다. 하나가 실패한 뒤 나머지가 모두 0초 만에 `Failed to connect to /127.0.0.1`로 실패하면 도구가 꺼진 것이니 거기서부터 다시 돌린다. iOS 27에서 암호를 저장할지 묻는 카드에 걸리면 시뮬레이터의 설정에서 암호 자동 완성을 끈다. 자세한 것은 [런북 11절](runbook.md#11-로컬-에뮬레이터로-앱-화면-보기).
- 되는지만 보는 검사다. 모양은 아래 표로 눈으로 본다.

### 화면 확인표

**해 봄** — 2026-12-29 밤에 네 탭, 기능 화면, 설정, 시트, 자판이 뜬 화면을 밝게, 어둡게, 가장 큰 글씨로, 가장 작은 폰에서 봤다([본 것](../tasks/screens-checked.md#iphone에서-다시-본-것)). 그 뒤에 사진 보관이 들어가서, 2026-12-30에 아래를 시험용 앱(`88a09ad`와 `e5a862b`)으로 봤다. 화면으로 다시 볼 때는 `npm run demo -- --two`로 켠다.

사진이 나오는 화면. 사진을 이제 휴대폰에 남긴 것으로 그린다.

- [x] 오늘: 앱을 껐다 켜면 커버가 처음부터 또렷한지. 작년 오늘
- [x] 캘린더: 달력 칸의 사진, 일정 위쪽의 사진, 일정 사진 넣기와 지우기
- [x] 우리: 사진 묶음, 크게 보기(넘기기, 키우기, 저장, 지우기)
- [x] 채팅: 사진 두 장 보내기, 받은 사진 크게 보기
- [x] 밥, 빙고, 처음 한 것들, 위시리스트의 사진 넣기·바꾸기·빼기. 밥은 카메라 화면의 앨범 단추로 넣었다(시뮬레이터에는 카메라가 없다)
- [x] 커버와 프로필 사진 바꾸기. 상대 화면도 바뀌는지

2026-12-29 밤의 기록에 적혀 있지 않던 네 가지.

- [x] 왼쪽 끝을 밀어 뒤로 가기: 가입, 연결(연결이 끊긴 뒤 새로 연결할 때도), 적다 만 일정. 적던 것이 말없이 사라지지 않는지
  - 일정: 아이폰에서는 아래로 끌어내려 닫는 화면이다. 끌어내리면 "쓰던 내용을 버릴까요?"를 묻는다. 왼쪽 끝을 밀면 그대로 있다.
  - 가입: 계정을 만든 뒤의 단계(이름, 코드)에서는 밀어도 그대로 있다. 맨 앞의 이메일 화면에서는 첫 화면으로 가고, 적던 이메일은 비워진다. 한 칸이라 그대로 두었다.
  - 연결이 끊긴 뒤: "연결을 끊었어요" 화면으로 돌아간다. 반쯤 넣은 코드만 사라진다.
- [x] 코드를 넣을 때 글자가 겹쳐 보이지 않는지. 비밀번호 칸은 눈 모양을 눌러도 영문 자판인지
- [x] 일정의 장소를 누르면 Apple 지도가 열리는지. 망원동, 가평, 전주, 수안보온천은 제자리를 찾는다. "수안보" 한 단어는 이탈리아의 비슷한 이름으로 간다. 애플 지도의 검색 결과라 앱에서 고칠 것은 없다
- [x] 어두운 화면에서 날짜와 시각 고르기가 읽히는지

- **통과**: 깨지거나 가려진 것, 비어 있는 사진이 없다.
- **안 되면**: 화면을 찍고(`xcrun simctl io booted screenshot 이름.png`) 고친다. 안드로이드도 같은 부품을 쓰므로 `Platform.OS === 'ios'` 쪽만 바꿀 수 있는지 먼저 본다. 화면 사진은 커밋하지 않는다.
- 패키지를 올리거나 함께 쓰는 부품을 크게 고친 뒤에는 모든 화면을 다시 본다. 화면마다 볼 것은 [앱 직접 보기](../tasks/look-around.md#화면마다-볼-것)의 표에 있다.

## 꼭 볼 것

### 사진 보관

한 번 본 큰 사진과 달력 칸의 작은 사진을 휴대폰에 남겨, 앱을 다시 켜도 서버에서 받지 않는다([ADR-049](decisions.md)). 안드로이드 가상 휴대폰에서 아래를 모두 확인했고, 아이폰에서도 **해 봤다** — 2026-12-30, 시험용 앱, iPhone 17e와 iPhone 16, iOS 26.5. 아이폰에서만 다른 것은 아래 3번의 `tmp` 하나였고 고쳤다. 1번과 2번은 고치기 전의 `88a09ad`로 봤다. 고친 `e5a862b`에서는 앱을 켤 때, 로그아웃, 계정 삭제와 4번을 봤다. 두 코드의 차이는 파일을 지우는 곳뿐이다.

앱의 폴더를 여는 준비다. 앱을 다시 깔면 폴더가 바뀌므로 첫 줄부터 다시 한다.

```bash
D=$(xcrun simctl get_app_container booted com.shingiseop.twowo data)
kept() { for d in photos ImagePicker ImageManipulator Camera; do echo "$d $(find "$D/Library/Caches/$d" -type f 2>/dev/null | wc -l)"; done; }
```

**1. 다시 켜도 서버에서 받지 않는지.** 하늘 계정으로 캘린더를 열고, 우리 탭의 사진을 크게 보며 다섯 장쯤 넘긴다. 그다음 가짜 서버에서만 큰 사진을 모두 지우고 앱을 다시 켠다.

```bash
kept
B=http://127.0.0.1:8085/v1; P="$B/projects/demo-coupleapp/databases/(default)/documents/couples/seed-couple/photoData"
curl -sg -H "Authorization: Bearer owner" "$P?pageSize=300&mask.fieldPaths=x" | grep -o '"name": "[^"]*"' | cut -d'"' -f4 | while read -r n; do curl -sg -X DELETE -H "Authorization: Bearer owner" "$B/$n" > /dev/null; done
xcrun simctl terminate booted com.shingiseop.twowo; xcrun simctl launch booted com.shingiseop.twowo
```

- **나와야 하는 것**: `kept`의 `photos`가 본 사진 수쯤이다. 다시 켠 앱에서 아까 본 사진은 크게 나오고, 보지 않은 사진은 "불러오지 못했어요"가 나온다.
- **통과**: 둘 다 맞다. 휴대폰에 남긴 것으로 그렸다는 뜻이다. 끝나면 `npm run emulator:seed`로 기록을 되돌린다. (12-30: 10개가 남았고, 서버의 큰 사진 113장을 지운 뒤 켠 앱에서 본 네 장은 또렷하고 보지 않은 두 장은 "사진을 불러오지 못했어요"였다.)
- **안 되면**: `kept`의 `photos`가 0이면 남기지 못한 것이고(`writePhotoFile`), 0이 아닌데 나오지 않으면 읽지 못한 것이다(`readPhotoFile`). 둘 다 `core/photos/files.ts`에 있다.

**2. 지워야 할 때 지워지는지.** 줄마다 한 뒤 `kept`를 본다.

| 한 일 | `photos` | 나머지 셋 |
| --- | --- | --- |
| 채팅에서 사진 두 장 보내기 | 그대로거나 늘어남 | 늘어남(고르고 줄이며 생긴 사본) |
| 앱을 껐다 켜기 | 그대로 | 0 |
| 사진 크게 보기에서 그 사진 지우기 | 그 사진의 파일이 없어진다. 다음 사진으로 넘어가며 새로 받은 것이 더해져 수는 늘 수도 있다 | 0 |
| 로그아웃 | 0 | 0 |
| 다시 로그인해 사진을 본 뒤 연결 끊기 | 0 | 0 |
| 되돌리고 사진을 본 뒤, **상대 휴대폰에서** 연결 끊기 | 0 | 0 |
| 앱을 꺼 둔 사이 상대가 끊은 뒤 앱을 켜기 | 0 | 0 |
| 새로 연결해 다른 커플이 되기 | 0. 그 뒤로는 새 커플의 사진만 | 0 |
| 계정 삭제 | 0 | 0 |

- **통과**: 표와 같다(12-30에 아홉 줄 모두 맞음). 0이 아닌 것이 있으면 `core/photos/sessionCache.ts`와 `files.ts`부터 본다.

**3. 다른 곳에 남은 사진이 없는지.** 로그아웃한 뒤 앱의 폴더를 통째로 훑는다. 안드로이드에서는 이렇게 해서 두 곳을 더 찾았다.

```bash
grep -rla "/9j/4AA" "$D"                                       # 글로 적힌 사진
find "$D" -type f -size +2k -exec sh -c '[ "$(head -c 3 "$1" | xxd -p)" = ffd8ff ] && echo "$1"' _ {} \;   # 사진 파일
ls "$D/tmp"                                                    # 프로필 사진의 원본
```

- **나와야 하는 것**: 첫 명령에서 `RCTAsyncLocalStorage_V1` 안의 파일만 나온다. 두 사람의 작은 프로필 사진이고, 계정을 지울 때만 지우기로 한 것이다([이 휴대폰에만 남기는 것](architecture.md#이-휴대폰에만-남기는-것)). 둘째 명령은 아무것도 나오지 않고, `tmp`에는 `TemporaryItems`만 있다.
- **안 되면**: `Library/Caches/com.shingiseop.twowo`의 `Cache.db`나 `fsCachedData`가 나오면 [고친 것 2번](#2-서버의-답이-파일로-남음)이 빠진 것이다. 계정을 지운 뒤에도 나오면 고칠 것이다.
- 12-30에 이렇게 훑어 하나를 더 찾았다. 프로필 사진을 고르면 자르는 화면이 원본(2~4MB)을 앱의 `tmp`에 두고 갔고, 로그아웃하거나 계정을 지워도 남았다. 지금은 앱을 켤 때, 로그아웃할 때, 계정을 지울 때 지우고 셋 다 봤다(`e5a862b`).

**4. 인터넷이 없을 때.** [시험용 앱](#시험용-앱)으로 본다. 사진을 몇 장 본 뒤, 우리 탭의 사진 목록을 열어 둔 채 가짜 서버를 켠 창에서 Ctrl+C를 누른다. 아까 본 사진과 보지 않은 사진을 열어 보고, 앱을 새로 켜 본다.

- **나와야 하는 것**: 본 사진은 바로 또렷하다. 보지 않은 사진은 흐린 채 기다린다. 목록을 나갔다가 다시 열면 "불러오지 못했어요"가 나온다. 새로 켜면 커버와 며칠째만 보이고 나머지는 빈 칸이다. 일정과 사진의 목록은 휴대폰에 남기지 않기 때문이다(BR-PV6).
- **통과**: 12-30에 그대로 나왔다.
- **안 되면**: 켜 둔 앱에서 본 사진이 나오지 않으면 `core/photos/index.ts`의 `resolvePhotoUri`를 본다.

### 기록 내보내기

**해 봄** — 2026-12-31 밤, 출시용으로 만든 시험용 앱(iPhone 17e, iOS 26.5)으로. 찍은 사진과 크기가 비슷한 지어낸 사진을 넣고, 만든 파일을 가짜 서버의 기록과 사진에 하나씩 견줬다. 작은 사진으로는 12-29와 12-30에도 했다.

| 본 것 | 결과 |
| --- | --- |
| 사진 113장(42MB)과 1,013장(374MB). 고치기 전의 코드로는 513장(189MB)도 | 서버와 모두 같음. "파일에 저장"으로 저장한 파일도 같음 |
| 만들던 파일: 저장한 뒤, 공유 창을 닫은 뒤, 모으는 도중에 앱을 끄고 다시 켠 뒤 | 남지 않음 |
| 모으는 동안 다른 앱에 30초 갔다 옴, 화면을 3분 반 끔 | 멈췄다가 돌아오면 이어서 모음. 파일도 온전함 |
| 모으는 동안의 연결 끊기, 계정 삭제 화면 | 빨간 단추가 꺼져 있고, 공유 창을 닫으면 켜짐. 두 화면에서 내보낸 것도 온전함 |
| 모으는 도중에 인터넷이 8초 끊겼다 이어짐 | 3초 만에 이어서 모음. 파일도 온전함 |
| 모으는 도중에 인터넷이 끊긴 채로 있음 | 12초 뒤 "내보내지 못했어요". 만들던 파일은 남지 않고 다시 할 수 있음 |
| 이어져 있는데 서버가 조용해짐 | 6분쯤 뒤에 같은 알림. 남는 것 없음 |
| 다 만든 뒤 앱의 폴더 | 서버의 답이나 사진이 다른 곳에 남지 않음 |
| 저장 공간이 모자랄 때 | 보지 않음. [실제 아이폰에서만](../tasks/screens-checked.md#iphone에서-다시-볼-것) 볼 수 있다 |

보면서 세 가지를 고쳤다. 자세한 까닭은 [명세](specs/record-export.md)와 [ADR-050](decisions.md)에 있다.

- **사진이 아주 많으면 앱이 꺼졌다.** 1,013장을 받다가 파일이 262MB일 때 꺼졌다. Firestore가 연결 하나로 받은 글자를 모두 들고 있어서다.
- **꺼지지 않게 한 뒤에도 메모리가 계속 늘었다.** 화면이 쓰는 Firestore는 한 번 읽은 사진을 남겨 둔다. 이제 내보내기는 읽은 것을 남기지 않는 길로 따로 읽는다. 두 휴대폰이 함께 쓰는 코드라 [안드로이드에서도 다시 봐야 한다](../tasks/screens-checked.md#안드로이드에서-다시-볼-것).
- **"파일에 저장"을 누르고 곧바로 바깥을 누르면 "기록을 모으고 있어요"에 멈췄다.** 앱을 다시 켤 때까지 내보내기도, 연결 끊기도 할 수 없었다. 아이폰이 이때는 공유 창이 닫힌 것을 앱에 알리지 않는다. 이제 화면이 눌리고 1초 뒤에 풀린다.

걸린 시간과 메모리다. 앱을 끄지 않고 세 번씩 잇달아 했다. 괄호 안은 읽는 방법을 바꾸기 전(`53dee0d`)이다.

| 사진 | 파일의 크기 | 모으기 | 앱이 쓴 메모리: 처음 누르기 전 | 세 번 가운데 가장 많을 때 |
| --- | --- | --- | --- | --- |
| 113장 | 42MB | 0.5초 (1.3초) | 200MB | 223MB (357MB) |
| 1,013장 | 374MB | 3.8초 (9.5초) | 200MB | 251MB (1,534MB) |

내보내지 않고 사진만 오래 넘겨 봐도 꺼지는지도 봤다. 큰 사진을 처음 볼 때는 화면이 쓰는 Firestore로 받기 때문이다. 처음 보는 사진 150장을 넘기는 동안 연결 하나에 쌓인 것은 15~23MB까지여서, 앱이 꺼지는 268MB에 한참 못 미쳤다. 가짜 서버가 45초에서 1분쯤마다 답을 끝내고 앱이 새로 잇기 때문이다. 운영 서버가 얼마마다 끝내는지는 확인하지 못했다. 끝내지 않는다고 쳐도, 처음 보는 사진을 앱을 떠나지 않고 800장쯤 이어서 넘겨야 닿는다. 앱이 쓴 메모리는 290MB에서 391MB로 늘었다. 크게 본 사진을 앱을 끌 때까지 들고 있어서다.

다시 할 때는 설정 → 기록 내보내기 → 파일 만들기 → 공유 창에서 "파일에 저장". 한 번은 공유 창을 그냥 닫는다.

- **나와야 하는 것**: 2초쯤 뒤 공유 창이 열린다. 찍은 사진과 비슷한 큰 사진은 `npm run emulator:seed -- --photos <폴더>`로 채운다.
- **통과**: 두 번 모두 끝난 뒤 `ls "$D/Library/Caches"`에 `Export` 폴더가 없다. `D`는 위의 [사진 보관](#사진-보관)에서 정한 것이다.
- **파일이 온전한지**는 이렇게 센다. 사진 수가 채우기 스크립트가 알려 준 것과 같고 빠진 사진이 0이면 된다: `node -e 'const b=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log("기록",Object.values(b.records).flat().length,"사진",Object.keys(b.photoData).length,"빠진 사진",b.missingPhotos.length)' <저장한 파일>`
- **안 되면**: `core/export/exportFile.ts`(파일과 공유 창)와 `coupleExport.ts`(읽기)를 나눠 본다. 읽기가 문제면 안드로이드에서도 같은 일이 생긴다.
- "기록이 많아 한 번에 내보내지 못해요"는 고장이 아니라 정해 둔 한도다([명세](specs/record-export.md) BR-3, 기록과 사진을 합쳐 25,000개).

### 알림

**해 봄** — 2026-12-29 밤. "1시간 전" 알림이 앱을 나가 있을 때도, 완전히 껐을 때도 제시각에 왔고, 누르면 그 일정이 열렸다. 일정을 지우거나 상대가 시각을 바꾸면 예약도 따라 바뀌었다. 시뮬레이터에서 더 볼 것은 없다. 잠금 화면에서의 모양과 소리는 [실제 아이폰](#실제-아이폰에서만-알-수-있는-것)에서 본다.

아이폰은 정한 시각에 울리므로 안드로이드의 "늦게 울리는 사이" 문제는 생기지 않는다.

## 출시용 앱 만들기

### 먼저: 어느 서버에 붙는 앱인가

출시용 앱은 두 가지로 나눠 만든다. 섞으면 시험하다가 운영 서버에 기록을 남긴다.

| | 그대로 만든 앱 | 시험용 앱 |
| --- | --- | --- |
| 붙는 서버 | 운영 서버 | 이 Mac의 가짜 서버 |
| 볼 것 | **로그인 화면이 뜨는지까지만.** 로그인하거나 가입하지 않는다 | 기능과 속도 전부 |
| 만드는 법 | 코드를 고치지 않는다 | `core/config/firebase.ts`의 `emulatorHost` 줄에서 `__DEV__` 조건을 잠시 뺀다. 커밋하지 않는다 |

까닭: 출시용은 `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST`를 무시하게 되어 있고 테스트가 지킨다(`core/config/__tests__/firebase.test.ts`). 실수로 가짜 서버에 붙은 앱이 나가지 않게 하려는 것이다.

**안드로이드에서는 이렇게 했다.** 시험용 앱은 같은 방법이다. 안드로이드의 출시용은 `http` 주소를 막으므로 만들어진 `android/`에서 그것도 잠시 풀었다([순서](android.md#시험용-앱)). 그대로 만든 앱은 이 PC에 `.env`가 없어 운영 값 대신 아무 데도 없는 값(`demo-coupleapp`)으로 만들었고, 첫 화면·가입 화면·약관까지만 봤다. 화면은 대부분 개발용 앱으로 보고, 속도와 사진 보관은 시험용 앱으로 봤다.

### 그대로 만든 앱

**해 봄** — 2026-12-30에 `fd7c178`로 만들어 시뮬레이터에서 로그인하기 전의 화면을 모두 봤고([본 것](../tasks/screens-checked.md#iphone-출시용-앱)), `e5a862b`로 다시 만들어 첫 화면과 로그인 화면을 봤다. `.env`에 운영 값이 있고 `EXPO_PUBLIC_APP_ENV=production`인지 먼저 본다. 바꿔야 하면 사용자에게 묻는다.

```bash
grep -o "^EXPO_PUBLIC_[A-Z_]*" .env          # 이름만 본다. 값은 화면이나 문서에 옮기지 않는다
npm run check:release
npx expo prebuild -p ios --no-install
SENTRY_DISABLE_AUTO_UPLOAD=true npx expo run:ios --device "iPhone 17e" --configuration Release
```

- **나와야 하는 것**: `.env.example`의 `EXPO_PUBLIC_` 이름들, 문제없다는 두 줄, 시뮬레이터에 첫 화면.
- **통과**: 첫 화면과 로그인 화면이 뜬다. 여기까지만 본다.
- **안 되면**: 켜자마자 꺼지면 `xcrun simctl spawn booted log stream --predicate 'process == "app"' --level error`를 켜 두고 다시 연다. 개발용에서는 되고 출시용에서만 안 되면 ADR-045의 문제부터 의심한다.

### 시험용 앱

**해 봄** — 2026-12-30에 아래 명령으로 `88a09ad`와 `e5a862b`를 만들었다(iOS 26.5). [사진 보관](#사진-보관), [사진이 나오는 화면](#화면-확인표), [기록 내보내기](#기록-내보내기)를 이 앱에서 봤고, 자동 흐름은 `e5a862b`에서 9/9다. 알림은 `fd7c178`로 만든 것에서 봤다.

```bash
sed -i '' 's/= __DEV__ ? process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST : undefined;/= process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST;/' core/config/firebase.ts
git diff --stat core/config/firebase.ts       # 한 줄이 바뀌었다고 나와야 한다
npm run emulator                              # 다른 창에서. 켜져 있으면 그대로 둔다
npm run emulator:seed
SENTRY_DISABLE_AUTO_UPLOAD=true EXPO_PUBLIC_APP_ENV=development EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=127.0.0.1 npx expo run:ios --device "iPhone 17e" --configuration Release
npm run e2e -- --device <UDID>
```

- `EXPO_PUBLIC_APP_ENV=development`는 시험하다 난 오류가 실제 Sentry로 가지 않게 한다. 셸에 준 값이 `.env`보다 앞선다.
- **나와야 하는 것**: 지어낸 하늘 계정으로 로그인된다. 운영 서버에는 없는 계정이라, 로그인되면 가짜 서버에 붙은 것이다. 이때는 `firebase.ts`가 접속 정보를 통째로 가짜(`demo-coupleapp`)로 바꾸므로, 붙지 못해도 운영 서버로 가지 않는다.
- **통과**: 자동 흐름이 9/9이고, [사진 보관](#사진-보관)과 [기록 내보내기](#기록-내보내기)를 이 앱에서도 했다. 개발용에서만 본 것은 통과로 치지 않는다.
- **안 되면**: 로그인이 "인터넷 연결을 확인해 주세요"로 끝나면 가짜 서버가 켜져 있는지, 만들어진 `Info.plist`의 `NSAllowsLocalNetworking`이 `1`인지 본다.

끝나면 **반드시** 되돌린다.

```bash
xcrun simctl uninstall booted com.shingiseop.twowo
git checkout -- core/config/firebase.ts
git diff --stat core/config/firebase.ts       # 아무것도 나오지 않아야 한다
```

### 길 셋

어느 길이든 [운영 서버](#운영-서버가-먼저)가 먼저다. 무엇을 고를지는 사용자가 정한다.

| 길 | 드는 것 | 이런 때 |
| --- | --- | --- |
| **가. 무료 계정으로 내 아이폰에** | 없음. [7일 뒤 만료, 기기 3대, 기기마다 앱 3개](https://developer.apple.com/help/account/basics/about-your-developer-account) | 며칠 써 본다. 지금까지 이렇게 했다 |
| **나. 유료 계정, 이 Mac에서 빌드** | 애플 개발자 계정 | TestFlight나 앱스토어로 간다 |
| **다. 유료 계정, Expo 서버에서 빌드** | 위에 더해 Expo 계정과 환경 변수 등록 | Mac이 없을 때 |

**추천: 가로 시작하고, 매주 다시 까는 것이 번거로우면 나로 옮긴다.** 다는 이 앱에서 얻는 것이 없다. Mac이 있고, 운영 값을 바깥 서버에 하나 더 두게 된다.

#### 가. 무료 계정으로 내 아이폰에

**해 봄** — 2026-11-04에 케이블로, 11-06에 무선으로, 2026-12-31에 두 대에. 처음 한 번 할 일(케이블, Xcode에 Apple 계정, 개발자 모드, 신뢰)은 [런북 8절](runbook.md#8-무료-apple-id로-실기기-설치-apple-developer-가입-전)에 있다.

```bash
xcrun devicectl list devices
npx expo prebuild -p ios --no-install
/usr/libexec/PlistBuddy -c "Delete :aps-environment" ios/app/app.entitlements
SENTRY_DISABLE_AUTO_UPLOAD=true npx expo run:ios --device "<아이폰 이름>" --configuration Release
```

- 셋째 줄이 있는 까닭: [SDK 56의 `expo-notifications`는 `aps-environment`를 늘 넣는데](https://docs.expo.dev/versions/v56.0.0/sdk/notifications/) 무료 팀은 이 권한을 쓸 수 없다. 이 앱의 알림은 모두 휴대폰이 스스로 거는 것이라 빼도 그대로 울린다.
- **나와야 하는 것**: 아이폰에 첫 화면이 열린다. 앞에 깐 것이 있으면 덮어쓰고 로그인은 남는다.
- **통과**: Mac에서 케이블을 뽑고 켜도 열린다.
- **안 되면**: 서명 오류면 `ios/app.xcworkspace`를 Xcode로 열어 Signing & Capabilities에서 자기 팀을 고르고 다시 한다. "신뢰할 수 없는 개발자"는 아이폰의 설정 → 일반 → VPN 및 기기 관리에서 신뢰한다.
- 7일이 지나면 열리지 않는다. 같은 명령으로 덮어 깐다. 지우고 깔면 남겨 둔 사진과 로그인이 사라진다.

#### 나. 유료 계정, 이 Mac에서

**확인 전**

1. 번호를 올린다. TestFlight에 올릴 때마다 `app.json`의 `ios.buildNumber`를 1씩 올리고 커밋한 뒤 `npx expo prebuild -p ios --no-install`. 같은 번호는 다시 올릴 수 없다.
2. `aps-environment`는 그대로 둔다. 파일에는 늘 `development`로 적히고, [배포용으로 낼 때 Xcode가 `production`으로 바꾼다](https://docs.expo.dev/versions/v56.0.0/sdk/notifications/).
3. 둘 가운데 하나로 만든다.

   **Xcode로** ([Expo의 안내](https://docs.expo.dev/guides/local-app-production/), [올리는 순서](https://docs.expo.dev/submit/ios-manual/)): `xed ios` → Signing & Capabilities에서 팀 → 위쪽 기기를 "Any iOS Device" → Product › Scheme › Edit Scheme에서 Release → Product › Archive → Distribute App → App Store Connect. `.env`의 값은 빌드할 때 저절로 들어간다. 셸에 준 값은 Xcode에 가지 않으므로 Sentry에 올리지 않으려면 `ios/.xcode.env.local`에 `export SENTRY_DISABLE_AUTO_UPLOAD=true`를 적는다. `ios/`를 지우고 다시 만들면 이 줄도 다시 적는다.

   **명령으로** ([안내](https://docs.expo.dev/build-reference/local-builds/)): Expo 로그인, fastlane, CocoaPods가 필요하다. git에 없는 `.env`는 이 길로도 가지 않는다고 본다(안내에는 적혀 있지 않다). 아래 다의 1~2번을 먼저 하고, `secret`으로 둔 값은 이 길에서 쓸 수 없으니 셸에 준다.

   ```bash
   eas build --platform ios --profile production --local
   ```

- **나와야 하는 것**: Xcode의 Organizer에 새 Archive 하나, 또는 이 폴더에 `build-….ipa`.
- **통과**: [출시용 앱 확인하기](#출시용-앱-확인하기)가 모두 맞고, App Store Connect의 TestFlight에 빌드가 나온다.
- **안 되면**: Archive에서 Sentry 단계가 실패하면 위의 `.xcode.env.local`. 올린 뒤 애플이 개인정보 파일을 고치라는 메일(ITMS-91053)을 보내면, 메일에 적힌 기능의 까닭을 `app.json`의 `ios.privacyManifests`에 더하고 다시 만든다.
- `.ipa`는 저장소에 넣지 않는다. `.gitignore`에 없으니 커밋하기 전에 본다.

#### 다. Expo 서버에서

**확인 전**

1. **운영 값을 Expo에 등록한다. 사용자가 직접 한다.** `.env`는 git에 없어 [서버 빌드로 가지 않는다](https://docs.expo.dev/eas/environment-variables/). 등록하지 않으면 켜자마자 로그인이 안 되는 앱이 만들어진다.

   ```bash
   eas login
   eas env:push production --path .env        # .env에 있는 것이 모두 올라간다. 먼저 열어 보고, 올리지 않을 것은 뺀 파일로 한다
   eas env:set production --name SENTRY_AUTH_TOKEN --value "<토큰>" --visibility secret --scope project
   eas env:list production
   ```

   필요한 이름은 `.env.example`의 `EXPO_PUBLIC_FIREBASE_*` 일곱 개(`MEASUREMENT_ID`는 없어도 된다)와 `EXPO_PUBLIC_SENTRY_DSN`이다. 앱 안에 그대로 들어가는 값이라 `secret`이 아니라 [`plaintext`나 `sensitive`로 둔다](https://docs.expo.dev/eas/environment-variables/usage/). `EXPO_PUBLIC_APP_ENV`는 `eas.json`에 있다.

2. **`eas.json`의 프로필에 `environment`를 적는다.** 적지 않으면 [배포 방법을 보고 정하는데](https://docs.expo.dev/eas/environment-variables/usage/), 우리 `preview`는 `distribution: "store"`라 운영 값을 쓰게 된다. `preview`에 `"environment": "preview"`, `production`에 `"environment": "production"`.

3. **빌드하고 올린다.**

   ```bash
   eas build --platform ios --profile production
   eas submit --platform ios --profile production
   ```

   `production`은 `autoIncrement`가 켜져 있어 `app.json`의 번호를 스스로 올린다. 바뀐 `app.json`을 [커밋해야 다음 번호가 이어진다](https://docs.expo.dev/build-reference/app-versions/). 묻지 않고 올리려면 `eas.json`의 `submit.production.ios`에 [`ascAppId`와 App Store Connect API 키의 자리](https://docs.expo.dev/submit/ios/)가 필요하다. 지금은 비어 있다. 키 파일은 저장소에 넣지 않는다.

- **나와야 하는 것**: 빌드 주소와 `finished`. 올린 뒤에는 App Store Connect의 TestFlight에 새 빌드.
- **통과**: 나와 같다. 받은 `.ipa`에서 [운영 값이 들어갔는지](#출시용-앱-확인하기)를 꼭 본다.
- **안 되면**: `eas env:list production`에 이름이 다 있는지, `eas.json`에 `environment`가 있는지부터 본다. 이 PC에서는 로그인하지 않아 아무것도 돌려 보지 않았다.
- `eas secret:create`는 [옛 명령이다](https://github.com/expo/eas-cli). 지금은 `eas env:set`을 쓴다. 런북 6장도 이렇게 고쳤다.

## 출시용 앱 확인하기

안드로이드에서 `apksigner`, `aapt2`로 본 것을 아이폰에서는 이렇게 본다. 그대로 만든 앱과 실제로 나눠 줄 앱에 모두 한다. 2026-12-30에 `e5a862b`로 그대로 만든 시뮬레이터용 앱에 아래 명령을 **해 봤고** 표의 가운데 칸이 그 결과다. 아이폰용과 Archive의 두 줄은 서명할 때 쓰는 것이라 **확인 전**이다.

셋 가운데 볼 것 하나만 실행한다. `.ipa`는 압축을 풀면 `Payload/` 안에 `.app`이 있다.

```bash
APP=$(xcrun simctl get_app_container booted com.shingiseop.twowo app)                       # 시뮬레이터에 깐 것
APP=$(ls -dt ~/Library/Developer/Xcode/DerivedData/app-*/Build/Products/Release-iphoneos/*.app | head -1)   # 아이폰용
APP=$(ls -dt ~/Library/Developer/Xcode/Archives/*/*.xcarchive/Products/Applications/*.app | head -1)        # Archive
```

```bash
codesign --verify --deep --strict --verbose=2 "$APP"; codesign -dv "$APP" 2>&1 | grep -E "Identifier|TeamIdentifier"; codesign -d --entitlements - "$APP"
plutil -p "$APP/Info.plist" | grep -E "UsageDescription|CFBundleShortVersion|CFBundleVersion|MinimumOS|NonExempt|DisplayName|NSAllows"
plutil -p "$APP/PrivacyInfo.xcprivacy"
for w in 127.0.0.1 10.0.2.2 pair-38a4e SENTRY_AUTH_TOKEN sntrys_ "PRIVATE KEY" example.com; do printf "%-20s %s\n" "$w" "$(grep -a -o -- "$w" "$APP/main.jsbundle" | wc -l)"; done
du -sh "$APP" "$APP/main.jsbundle"
```

| 무엇 | 통과 | 2026-12-30 | 안 되면 |
| --- | --- | --- | --- |
| 서명 | `valid on disk`. 아이폰용은 내 팀의 번호가 나온다. 앱스토어용은 `get-task-allow`가 없거나 `false`이고 `aps-environment`가 `production` | 시뮬레이터용이라 `valid on disk`까지. 실제 아이폰용은 12-31에 내 팀의 서명으로 통과(`99ca035`). 앱스토어용의 두 값은 아직 | 팀과 배포 방법을 다시 고른다. 무료 계정과 시뮬레이터에서는 이 두 값이 다른 것이 맞다 |
| 권한 문구 | `NSCamera`, `NSPhotoLibrary`, `NSPhotoLibraryAdd` 셋뿐이고 한국어다. 마이크·위치·추적이 없다 | 맞음 | `app.json`의 플러그인 설정 |
| 버전 | 1.0.0, 빌드 번호는 `app.json`과 같음, iOS 16.4부터, `ITSAppUsesNonExemptEncryption`은 `false` | 맞음(1.0.0, 1, iOS 16.4) | `prebuild`를 다시 한다 |
| 암호화하지 않은 주소 | `NSAllowsArbitraryLoads`가 `false`. `NSAllowsLocalNetworking`은 `true`(Expo의 틀에 들어 있다) | 맞음 | `prebuild --clean` |
| 개인정보 파일 | 파일이 있고 까닭 네 묶음이 들어 있다: 파일 시각(`C617.1`, `3B52.1`), 앱 설정(`CA92.1`), 남은 용량(`E174.1`, `85F4.1`), 켜진 시간(`35F9.1`). 앞의 셋은 `app.json`에 적은 것이고 마지막은 React Native가 `pod install` 때 더한다 | 네 묶음이 다 있음 | `npx expo prebuild -p ios --no-install`로 `app.json`을 `ios/`에 옮기고 `pod install`을 한 뒤 다시 만든다 |
| 개발용 주소 | `127.0.0.1`과 `10.0.2.2`가 0. 1 이상이면 시험용 앱이다 | 둘 다 0 | [되돌리기](#시험용-앱)를 하고 다시 만든다 |
| 운영 값 | `pair-38a4e`가 1 이상. 0이면 `.env` 없이 만든 것이다 | 2 | `.env`를 두고 다시 만든다 |
| 비밀값 | 나머지가 모두 0 | 모두 0 | 멈추고 사용자에게 알린다. 이미 나눠 준 앱이면 그 값을 새로 받아야 한다 |
| 크기 | 적어 둔다. 안드로이드는 AAB 57MB, 받을 때 26MB쯤이었다. 받는 크기는 TestFlight의 빌드 정보에 나온다 | 아이폰용 71MB, 압축하면 21MB(`fd7c178`). 시뮬레이터용은 125MB라 견줄 값이 아니다 | |

- `localhost`는 깨끗한 앱에도 두세 번 나온다. 라이브러리에 적힌 글자이고 쓰이지 않는다. `demo-coupleapp`은 운영 값으로 만들면 두 휴대폰 모두 0이다(Mac에서 세어 봄). PC에서 두 번 나온 것은 [운영 값 대신 이 값을 넣어 만든 앱](#먼저-어느-서버에-붙는-앱인가)이다.
- Firebase의 `EXPO_PUBLIC_*` 값은 앱 안에 보이는 것이 맞다. 지키는 것은 보안 규칙이다.
- **출시용에서만 생기는 문제**는 `npm run check:release`가 아이폰과 안드로이드의 묶음을 모두 본다(ADR-045). 네이티브 쪽은 보지 못하므로 시험용 앱에서 자동 흐름을 한 번 돌리고 카메라, 사진 고르기, 알림, 내보내기를 눌러 본다.

## 속도

**출시용으로 만든 시험용 앱으로만 잰다.** 개발용은 켤 때마다 코드를 새로 받아 느리다. 남은 메모리가 4GB 이상일 때 재고, 깔고 처음 켠 값은 따로 적는다. 세 번 재서 가운데 값을 쓴다.

시뮬레이터의 값은 Mac의 속도이고 가짜 서버도 같은 Mac에 있어, 실제 아이폰보다 빠를 수 있다. 기준으로 삼는 것은 실제 아이폰의 값이다. 시뮬레이터 칸은 2026-12-30에 시험용 앱으로 잰 것이다(iPhone 17e, iOS 26.5). 커버, 한 번 본 사진, 채팅 사진 세 줄은 `e5a862b`, 나머지는 사진을 휴대폰에 남기기 전인 `fd7c178`이다. 큰 사진 113장 내보내기만 2026-12-31의 코드로 쟀다.

| 무엇 | 안드로이드 가상 휴대폰 | 시뮬레이터 | 실제 아이폰 | 느리다고 보는 선 |
| --- | --- | --- | --- | --- |
| 깔고 처음 켜서 첫 화면까지 | 3.2초 | 1.5초 | | 4초 |
| 켜서 첫 화면까지(로그인 전) | 2.4초 | 1.3초 | | 2초 |
| 켜서 오늘 탭의 글이 보일 때까지 | 2.8초 | 1.4초 | | 2초 |
| 켜서 사진과 기록까지 다 찰 때까지 | 4.7초 | 1.4초 | | |
| 탭을 처음 열 때 | 바뀌기까지 0.3초, 다 차기까지 채팅 1.0초, 캘린더 0.9초, 우리 1.9초 | 바뀐 뒤 0.1초, 우리 0.3초 | | 1.5초 |
| 열어 본 탭으로 돌아갈 때 | 0.2초 | 바뀌면서 이미 차 있음 | | 0.3초 |
| 채팅·사진 목록 넘기기: 제때 그리지 못한 장면 | 채팅 1~5%, 사진 2~3% | | | 눈에 걸리면 |
| **다시 켜서 커버의 큰 사진이 선명해질 때까지** | 3.4초(사진을 남기기 전에는 4.5초) | 1.3초. 처음부터 선명하다 | | |
| **한 번 본 사진을 크게 열 때** | 0.4초(남기기 전에는 0.7초) | 0.3초. 화면이 바뀌는 시간이고, 처음 보는 사진도 같았다 | | |
| 기록 내보내기(작은 사진 120장쯤) | 9초 | 2초(113장) | | |
| 기록 내보내기(찍은 사진과 비슷한 113장) | 30MB. 모으기 21초, 옮기기 4초 | 42MB. 모으기 0.5초. [메모리](#기록-내보내기) | | |
| 채팅에 사진 한 장 보내기: 고른 뒤 또렷해질 때까지 | 4~11초. [가상 휴대폰의 탓](android.md#속도)이라 견줄 값이 아니다 | 0.5초 | | 와이파이에서 3초 |

두 휴대폰 모두 화면을 녹화해 장면을 세었다. 시뮬레이터의 녹화에는 손가락이 닿은 순간이 남지 않아, 탭은 바뀐 순간부터 쟀다.

```bash
xcrun simctl io booted recordVideo --codec h264 launch.mp4    # Ctrl+C로 끝낸다
```

1. 녹화를 켜고, 홈 화면에서 아이콘을 누르고, 화면이 다 찰 때까지 둔다.
2. QuickTime Player로 열어 방향키로 한 장면씩 넘긴다. 앱이 열리기 시작한 때와 글이 보인 때의 시각을 뺀다. ffmpeg가 있으면 `ffmpeg -i launch.mp4 -vf fps=30 shots/%04d.png`로 나눠, 장 번호의 차이를 30으로 나눈다.
3. 실제 아이폰은 제어 센터의 화면 기록으로 찍어 Mac으로 보낸다.
4. 넘기기는 눈으로 먼저 본다. 걸리면 Xcode의 Instruments에서 Animation Hitches로 어디인지 찾는다.

- **통과**: 표의 "느리다고 보는 선" 안이다. 1.5초가 넘게 기다리는 곳에는 기다린다는 표시가 있다.
- **안 되면**: 안드로이드에서 빨라진 까닭은 켤 때 서로 기다리며 읽던 것을 함께 읽게 한 것과 사진을 남긴 것이다. 아이폰도 같은 코드라 이미 들어 있다. 더 느린 곳이 있으면 거기부터 본다.

## 실제 아이폰에서만 알 수 있는 것

[앱 직접 보기](../tasks/look-around.md#아이폰에서만-알-수-있는-것)의 표를 그대로 쓴다: 카메라, 진동, 사진 키우기와 저장, 내보낸 파일 열기, 붙여넣기 허용 창, 알림, 화면 읽기, 비행기 모드, 찍은 사진의 방향과 위치 정보. 2026-12-31에 두 대에서 로그인, 예전 기록, 채팅·사진·캘린더 주고받기를 사용자가 확인했다. 그 표와 별도로 더 볼 것은 다섯이다. 앞의 셋은 시뮬레이터에서는 봤다.

- [ ] 탭을 천천히(1초쯤) 눌러도 바뀌는지
- [ ] 앱을 껐다 켰을 때 커버 사진이 바로 선명한지. 이동통신망에서도
- [ ] 비행기 모드에서, 켜 둔 앱으로 아까 본 사진을 다시 열기
- [ ] 새 버전을 덮어 깐 뒤 로그인과 남긴 사진이 그대로인지
- [ ] 프로필 사진을 자르는 화면의 단추가 한국어인지. 시뮬레이터에는 영어(`Cancel`, `Choose`)만 들어 있어 알 수 없었다

운영 서버 없이 실제 아이폰에서 먼저 보려면 [가짜 서버로 먼저 보려면](../tasks/look-around.md#가짜-서버로-먼저-보려면)의 순서로 한다. 시험용 앱(출시용)으로 볼 때는 그 순서의 2번 대신 위의 [시험용 앱](#시험용-앱) 명령에서 `127.0.0.1`을 이 Mac의 와이파이 주소로, `--device`를 아이폰 이름으로 바꾼다.

## 운영 서버가 먼저

**실제로 쓸 앱을 아이폰에 까는 것보다 운영 서버의 규칙과 인덱스가 먼저다.** 순서를 바꾸면 새 앱의 주요 기능 31가지가 거절된다. **2026-12-31 20:53에 올렸다.** 안드로이드도 같은 서버라 다시 할 필요가 없다.

- 결과, 명령, 되돌리는 법은 [배포 기록](../tasks/deploy-check.md)에 있다.
- 규칙이나 인덱스를 또 바꾸면 다시 올려야 한다. 실제 기록이 있는 서버를 바꾸는 일이라, 사용자가 "배포해"라고 하기 전에는 하지 않는다.

## 앱스토어까지 갈 때

둘이 쓰는 데에는 필요 없다. TestFlight의 [내부 테스트](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/)에도 심사 단계가 없어 아래의 기준에 걸리지 않는다. 두 앱에 공통인 요건은 허브의 안내서에 있고, 여기에는 이 앱에만 해당하는 것을 적는다. 심사 기준은 [2026-10-16판](https://developer.apple.com/app-store/review/guidelines/)을 봤다.

### 밖으로 나가는 데이터

코드에서 뽑았다. App Store Connect의 "앱이 수집하는 개인정보"를 채울 때 쓴다. [항목의 뜻](https://developer.apple.com/app-store/app-privacy-details/)과 [함께 쓰는 서비스가 모으는 것도 적어야 한다는 것](https://developer.apple.com/app-store/app-privacy-details/)은 애플의 글을 따른다.

| 무엇 | 어디로 | 애플의 항목 | 나와 이어짐 |
| --- | --- | --- | --- |
| 이메일, 계정 번호. 비밀번호는 로그인할 때 보낸다 | Firebase Auth | 이메일 주소, 사용자 ID | 예 |
| 이름, 프로필 사진 | Firestore `users` | 이름, 사진 또는 비디오 | 예 |
| 둘의 대화 | Firestore `messages` | 이메일 또는 문자 메시지. 앱 안의 둘만의 대화도 여기에 든다 | 예 |
| 일정, 채팅, 밥, 빙고, 커버, 위시리스트의 사진 | Firestore `photoData`, `photos`, `album` | 사진 또는 비디오 | 예 |
| 일정(제목, 장소로 적은 글, 메모), 상태 한 줄, 밥, 고마움, 한 마디, 칭찬, 노래, 위시리스트, 처음 한 것들, 빙고, 어디 갈까, 사귄 날 | Firestore | 기타 사용자 콘텐츠 | 예 |
| 오류가 났을 때: 오류 내용, 기종, iOS와 앱의 버전, 직전에 연 화면·누른 것의 이름·요청한 주소 | Sentry | 충돌 데이터, 기타 진단 데이터 | 아니요. 이름·이메일·대화·사진은 없다. 다만 요청한 주소에 커플의 번호(`couples/…`)가 들어 있다([고칠 것 7번](#mac에서-고칠-것)) |
| 켜고 화면을 옮기는 데 걸린 시간. 다섯 번에 한 번 | Sentry | 성능 데이터 | 아니요 |
| 켤 때마다 업데이트가 있는지 묻기: 설치마다 지은 임의의 번호, 앱과 iOS의 판 | Expo (`u.expo.dev`) | 기기 ID로 적거나, 묻지 않게 끈다([고칠 것 6번](#mac에서-고칠-것)) | 아니요 |
| 인터넷이 되는지 묻는 빈 요청 | Google (`clients3.google.com/generate_204`) | 없음. 우리가 담아 보내는 것이 없다 | — |

- 쓰는 까닭은 모두 "앱 기능"이다. Sentry의 세 줄은 [Sentry의 안내](https://docs.sentry.io/platforms/react-native/data-management/apple-privacy-manifest/)도 이어지지 않음, 추적 아님, 앱 기능으로 적으라고 한다.
- **추적은 없다.** 광고도, 다른 회사 데이터와 맞추는 일도 없어 추적 허용 창이 필요 없다.
- **모으지 않는 것**: 위치(장소는 직접 적은 글이다), 연락처, 결제, 광고 번호. 사진은 줄이며 새로 만들어져 찍은 위치가 빠진다. 이것은 [실제 아이폰의 사진으로 한 번 확인한다](../tasks/look-around.md#아이폰에서만-알-수-있는-것).
- 휴대폰에만 남기는 것(받은 사진, 설정)은 밖으로 나가지 않으므로 적지 않는다.
- 앱 안의 개인정보 처리방침에 빠진 것이 있다. [고칠 것 3번](#mac에서-고칠-것).

### 심사에서 걸릴 것

| 기준 | 지금 앱 | 할 일 |
| --- | --- | --- |
| 1. [1.2 사용자가 올리는 글과 사진](https://developer.apple.com/app-store/review/guidelines/): 거르기, 신고, 차단, 연락처 | 연락처만 있다(설정 → 앱 정보 → 문의하기). 거르기와 신고는 없다. "연결 끊기"가 상대를 막는 구실을 한다. 지침에 둘만 쓰는 앱의 예외는 적혀 있지 않다 | **사용자가 정한다.** 추천: "신고하기"를 채팅과 사진 메뉴에 더해 문의 메일로 보내고, 심사 메모에 "초대 코드로 이어진 두 사람만 서로의 글을 보고, 연결 끊기로 바로 막는다"고 적는다. 그래도 거르기를 요구할 수 있다 |
| 2. [2.1 심사용 계정](https://developer.apple.com/app-store/review/guidelines/): 로그인 앱은 계정과 켜져 있는 서버가 필요하다 | 없음. **서로 연결된 계정 두 개**가 필요하다. 혼자서는 초대 코드 화면에서 멈춘다 | 사용자가 운영 서버에 심사용 두 사람을 만들고 기록을 몇 개 넣는다. 심사하는 동안 무료 한도를 넘으면 서버가 그날 멈춘다 |
| 3. [개인정보 처리방침의 웹 주소](https://developer.apple.com/app-store/review/guidelines/) | 앱 안에만 있다 | 누구나 여는 웹 페이지에 올린다. 안드로이드에도 필요하다 |
| 4. [5.1.1(v) 앱 안의 계정 삭제](https://developer.apple.com/support/offering-account-deletion-in-your-app/): 계정과 나눈 글·사진까지 | **맞는다고 본다.** 설정과 시작 흐름에서 바로 지우고, 내가 쓰고 올린 것은 상대에게 보이던 것까지 지운다(ADR-041). 남는 것은 상대가 만든 것, 둘이 함께 만든 투표 결과와 빙고판, 다시 들어오는 것을 막는 계정 번호와 시각이다 | 남는 것 셋을 심사 메모에 적는다. 앱의 약관과 처리방침에는 이미 적혀 있다 |
| 5. [4.8 다른 로그인](https://developer.apple.com/app-store/review/guidelines/) | 이메일 로그인만 있어 "Apple로 로그인"이 필요 없다. `tasks/stage-8.md`에 필요하다고 적힌 것은 구글 로그인을 넣으려던 때의 글이다 | 구글 로그인을 넣으면 함께 넣는다 |
| 6. [개인정보 파일](https://docs.expo.dev/guides/apple-privacy/) | **적었다.** Expo가 미리 만들어 둔 부품은 자기 까닭을 앱에 넣지 않아서 `app.json`의 `ios.privacyManifests`에 적었다(`fd7c178`). 새 부품의 까닭이 빠지면 `npm test`가 실패한다 | 올린 뒤 `SDWebImage`를 짚어 돌려보내면 [미리 만든 꾸러미를 끄고](../tasks/screens-checked.md#iphone-출시용-앱) 다시 만든다 |
| 7. 암호화 신고 | `ITSAppUsesNonExemptEncryption`이 `false`라 묻지 않는다 | 없음 |

## Mac에서 고칠 것

PC에서 코드로만 보고 찾은 것이다. 1번과 2번은 2026-12-30에 Mac에서 같은 문제를 보고 고쳤다. 아래의 "그 밖"은 아직 하지 않았다.

### 1. 천천히 누른 탭이 바뀌지 않음

- **본 것**: 시뮬레이터에서 캘린더를 1초 눌렀다 떼면 바뀌지 않고, 짧게 누르면 바뀌었다.
- **고침** (`88a09ad`): `app/(tabs)/_layout.tsx`의 `pressOnly`가 두 휴대폰 모두에서 `onLongPress`를 떼어 낸다. 1초를 눌러도 바뀐다. 시험도 두 휴대폰으로 한다(`__tests__/app/tabs-and-settings.test.tsx`).
- **안드로이드에서 다시 볼 것**: 없다. 안드로이드의 동작은 그대로다.

### 2. 서버의 답이 파일로 남음

안드로이드에서는 통신 부품이 서버의 답을 10MB까지 파일로 적었고, 그 안에 대화와 사진이 있었다. 아이폰도 같았다. 시스템의 저장소(`NSURLCache`)가 `Library/Caches/com.shingiseop.twowo`에 답을 적었다.

```bash
D=$(xcrun simctl get_app_container booted com.shingiseop.twowo data)
ls -la "$D/Library/Caches/com.shingiseop.twowo" "$D/Library/Caches/com.shingiseop.twowo/fsCachedData" 2>/dev/null
grep -rlaE "/9j/4AA|<방금 채팅에 적은 말>" "$D/Library/Caches"
```

- **본 것**: 가짜 서버로 로그아웃한 뒤에도 대화, 일정, 사진이 그 파일에 남아 있었다. 운영 서버는 실시간으로 주고받는 답에 "저장하지 말 것"(`no-store`)이라고 적어 보낸다. 나머지 답은 로그인하지 않고는 볼 수 없어 확인하지 못했다.
- **고침** (`b7be13c`): `plugins/withIosNoHttpCache.js`가 `AppDelegate`에서 저장소를 끄고, 예전에 적힌 것도 앱을 켤 때 비운다. 고친 뒤에는 `Cache.db`가 비어 있고 `fsCachedData`가 없다.
- **안드로이드에서 다시 볼 것**: 없다. 아이폰의 설정만 바뀌었다.

### 그 밖

| | 무엇 | 까닭 | 언제 |
| --- | --- | --- | --- |
| 3 | 개인정보 처리방침에 넣을 것: 걸린 시간 기록(Sentry), 업데이트 확인(Expo), 인터넷 확인(Google), 받은 사진을 휴대폰에 남기는 것 | 글과 실제가 달라 심사에서 걸릴 수 있다. 두 휴대폰에 함께 적용된다 | 스토어에 낼 때. 글은 사용자가 확인한다 |
| 4 | `eas.json`의 `environment`와 `submit` | [다. Expo 서버에서](#다-expo-서버에서)의 2~3번 | 그 길을 고를 때 |
| 5 | `aps-environment`를 빼는 플러그인 | 원격 푸시를 쓰지 않는데(ADR-038) 무료로 깔 때마다 손으로 뺀다 | 무료 설치를 되풀이할 때 |
| 6 | 업데이트 확인 끄기(`updates.enabled: false`) | 앱을 다시 깔지 않고 고치는 기능(OTA)을 아직 쓰지 않는데 켤 때마다 Expo에 묻는다. 지금은 Expo가 채널 이름이 없다며 돌려보내고(400), 앱은 그대로 돈다 | OTA를 쓸지 정할 때. 끄면 위 표에서 한 줄이 빠진다 |
| 7 | Sentry로 보내는 주소에서 커플의 번호 가리기 | 요청한 주소가 `…/couples/{번호}/…`라, 운영 기록과 맞추면 누구인지 알 수 있다. 12-31부터 기록 내보내기가 대화를 읽는 주소(`…/couples/{번호}:runQuery`)도 그렇다. 가리면 "나와 이어지지 않음"으로 적어도 맞다 | 스토어에 낼 때 |

## 결과 적는 곳

Mac에서 한 것을 여기에 적는다. 비어 있으면 하지 않은 것이다. 비밀번호, 팀 번호, 실제 기록이 보이는 화면은 적지 않는다.

| 날짜 | 커밋 | 기기와 iOS | 한 것(확인표 번호) | 결과 |
| --- | --- | --- | --- | --- |
| 2026-12-29 밤~30 새벽 | `fd7c178`까지 | iPhone 17e, iPhone SE 시뮬레이터. iOS 26.5 | 안드로이드에 맞춘 뒤의 화면, 자동 흐름, 두 대로 가입부터 되돌리기까지, 출시용 앱 점검과 속도 | 결함 아홉 가지와 빠져 있던 개인정보 파일의 까닭을 찾아 고침. [본 화면 목록](../tasks/screens-checked.md#iphone에서-다시-본-것), [두 계정 검증 기록](two-account-qa.md) |
| 2026-12-30 새벽 | `321357a`~`e5a862b` | iPhone 17e, iPhone 16 시뮬레이터. iOS 26.5 | 1~9번 | 모두 통과. 찾아 고친 것 셋: 서버의 답에 대화와 사진이 남던 것(`b7be13c`), 천천히 누른 탭이 바뀌지 않던 것(`88a09ad`), 프로필 사진의 원본이 남던 것(`e5a862b`). 가끔 실패하던 통합 시험의 까닭도 찾아 고침(`81f617a`) |
| 2026-12-31 밤 | `53dee0d`와 그다음 커밋 | iPhone 17e 시뮬레이터. iOS 26.5 | PC에서 다시 쓴 기록 내보내기(`99ca035`), 자동 흐름 | 결함 셋을 찾아 고침: 사진이 아주 많으면 앱이 꺼지던 것, 공유 창 뒤에 멈추던 것, 내보낼수록 메모리가 늘던 것. [본 것](#기록-내보내기) |
| 2026-12-31 밤 | `99ca035` | 실제 iPhone 17e(iOS 27.2.1), 두 번째 아이폰 iPhone 16(iOS 26.6) | 10번, 11번의 설치. 이름표, 권한 문구, 개인정보 파일, 주소와 비밀값, 내 팀의 서명 | 점검표를 모두 통과(71MB). 두 대 모두 열리고 로그인됨. 예전 기록이 나오고 채팅, 사진, 캘린더가 서로 오감(사용자가 확인). 무료 계정이라 2027-01-07까지 열림. 오류 기록(Sentry)은 꺼 둔 채로 만듦 |
| 2026-12-31 23:32 | `a7f0b69` | 같은 두 대 | 기록 내보내기를 고친 것으로 덮어 깔기 | 깔림. 아직 열어 보지 않음 |
| | | | | |

## 막힐 때

| 이런 때 | 이렇게 |
| --- | --- |
| `The sandbox is not in sync with the Podfile.lock` | `cd ios && pod install && cd ..` |
| `pod install`이 버전을 찾지 못함 | `cd ios && pod install --repo-update && cd ..` |
| `pod install`이 `Unicode Normalization not appropriate`로 멈춤 | 명령 앞에 `LANG=en_US.UTF-8`을 붙인다 |
| 빌드가 예전 것과 섞인 듯함 | `npx expo prebuild -p ios --clean --no-install`, 그다음 `npx expo run:ios --no-build-cache …` |
| `AppDelegate template changed`나 `Podfile 에서 … 찾지 못했습니다` | Expo를 올리면서 틀이 바뀐 것이다. `plugins/withIosSceneLifecycle.js`나 `withPodsMinDeploymentTarget.js`를 새 틀에 맞춘다 |
| `demo`가 "8081 포트를 다른 개발 서버가 쓰고 있습니다" | 다른 앱의 개발 서버를 끈다. 내가 켠 것이 아니면 사용자에게 묻는다 |
| 가짜 서버가 Java 버전을 탓하며 켜지지 않음 | `npx firebase-tools@15 --config firebase.emulator.json emulators:start --only auth,firestore,storage --project demo-coupleapp` |
| 시뮬레이터 앱이 없음 | Xcode 27부터 Device Hub가 보여 준다. `npm run demo`가 알아서 연다 |
| 자동 흐름이 암호 저장 카드에서 멈춤 | 시뮬레이터의 설정에서 암호 자동 완성을 끈다 |
| 시뮬레이터 두 대가 켜져 있어 `booted`가 엉뚱한 것을 가리킴 | `booted` 자리에 `xcrun simctl list devices booted`의 UDID를 적는다. `expo run:ios`의 `--device`에도 이름 대신 UDID를 줄 수 있다. 12-30에는 그렇게 했다 |
| 서명 오류에 `Push Notifications` 또는 `aps-environment` | 무료 계정이다. [가](#가-무료-계정으로-내-아이폰에)의 셋째 줄을 한다 |
| Sentry 단계에서 빌드가 실패 | 명령이면 `SENTRY_DISABLE_AUTO_UPLOAD=true`를 앞에 붙인다. Xcode면 `ios/.xcode.env.local`에 적는다 |
| 아이폰의 앱이 열리지 않고 바로 닫힘 | 깐 지 7일이 지났다. 지우지 말고 다시 덮어 깐다 |
| 출시용 앱에서 여러 기능이 거절됨 | [운영 규칙](#운영-서버가-먼저)이 저장소보다 예전 것인지 먼저 본다. 규칙을 바꾸고 배포하지 않으면 이렇게 된다. 앱을 고치지 않는다 |
| 출시용 앱의 로그인이 아예 안 됨 | `.env` 없이 만든 것이다. [확인하기](#출시용-앱-확인하기)의 "운영 값" 줄을 본다 |
| 화면을 고쳤는데 안드로이드에서 어긋남 | 공통 부품은 두 휴대폰에서 봐야 한다. [안드로이드 문서](android.md#가짜-서버로-화면-보기)의 순서로 다시 본다 |
