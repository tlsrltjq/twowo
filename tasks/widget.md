# 홈 화면 위젯: 조사 결과와 제안 (2026-12-29)

확인한 것은 문서와 이미 설치된 패키지의 소스까지다. 패키지를 설치하거나 이 프로젝트에서 위젯을 빌드해 보지는 않았다. **새 패키지라서 사용자 확인을 받은 뒤에 시작한다.**

## 지원 상태

| 궁금한 것 | 답 | 근거 |
| --- | --- | --- |
| SDK 56에서 쓸 수 있나 | 된다. `expo-widgets` ~56.0.27이 iOS 위젯과 잠금 화면 위젯을 만든다. SDK 56에서 안정판이 됐다. 안드로이드는 56에서 지원하지 않는다 | [SDK 56 문서](https://docs.expo.dev/versions/v56.0.0/sdk/widgets/), [SDK 56 발표](https://expo.dev/changelog/sdk-56), `node_modules/expo/bundledNativeModules.json` |
| 네이티브 코드를 직접 써야 하나 | 아니다. `@expo/ui`의 SwiftUI 부품으로 쓰고, prebuild가 위젯 대상과 App Group을 만든다. React Native의 `View`·`Text`, 훅, 비동기 일은 위젯 안에서 쓸 수 없다 | SDK 56 문서 |
| 사진을 넣을 수 있나 | 된다. 앱이 공유 폴더(`widgetsDirectory`)에 JPG를 써 두고 `Image`의 `uiImage`로 읽는다. 크기 제한은 문서에 없어 작게(긴 변 800px 안쪽) 쓰고 기기에서 봐야 한다 | SDK 56 문서, `node_modules/@expo/ui/ios/ImageView.swift` |
| 누르면 원하는 화면이 열리나 | 된다. `widgetURL('twowo://…')` | `node_modules/@expo/ui/src/swift-ui/modifiers/widgets.ts` |
| 무료 Apple 계정으로 서명되나 | 위젯에 필요한 App Groups는 무료 팀에도 열려 있다. App ID가 하나 더 든다(7일에 10개까지) | Xcode 27.3의 `DVTPortalCachedPortalCapabilities.json`(`XCODE_FREE_PROGRAM` 포함), [계정 안내](https://developer.apple.com/help/account/basics/about-your-developer-account) |

## 할 수 없는 것

위젯은 스스로 서버를 읽지 못한다. 앱이 마지막으로 적어 준 것만 보여 준다. 상대가 새로 남긴 것을 위젯에 바로 띄우려면 서버가 휴대폰을 깨워야 하는데, 지금은 서버 코드를 돌릴 수 없고(ADR-032) 무료 계정에는 푸시 권한도 없다.

그래서 **상대의 한 줄이나 새 메시지는 위젯에 두지 않는 것이 좋다.** 내가 앱을 열기 전까지 옛것이 남아, 지금 이야기처럼 잘못 읽힌다.

## 제안

앱을 열지 않아도 틀리지 않는 것만 담은 위젯 하나로 시작한다.

- **작은 칸·중간 칸**: 커버 사진 위에 "413일째". 오늘 탭의 커버와 같은 모습이다. 중간 칸에는 다가오는 일정 한 줄을 더한다.
- **잠금 화면**: "413일째" 한 줄.
- 날짜가 바뀌면 숫자도 바뀐다. `updateTimeline`에 앞으로 60일치를 미리 적어 둔다. 앱을 열 때마다 다시 적는다.
- 커버나 사귄 날이나 일정이 바뀌면 앱이 다시 적는다. 상대가 바꾼 것은 내가 앱을 열 때 따라온다.
- 로그아웃하거나 연결이 끊기거나 계정을 지우면 위젯을 비우고 공유 폴더의 사진을 지운다. 잠긴 휴대폰에서도 보이는 자리라 이것이 빠지면 안 된다.

필요한 것:

1. 패키지: `expo-widgets`, 그리고 지금은 `expo-router`를 따라 들어와 있는 `@expo/ui`를 직접 적기
2. `app.json`에 위젯 이름과 크기, 앱을 다시 빌드하고 아이폰에 다시 설치
3. 스펙(`docs/specs/widget.md`)과 테스트: 앞으로 60일의 숫자, 비우는 때 네 가지, 커버가 없을 때
4. 위젯만 따로 커밋해 되돌리기 쉽게 하기. 시뮬레이터의 개발용 빌드와 배포용 빌드가 모두 되고, 비우는 것까지 될 때만 남긴다
5. 아이폰에 깔 때 App Group이나 두 번째 App ID 때문에 서명이 막힐 수 있다. 위젯 없이 까는 방법을 [앱 직접 보기](look-around.md)에 함께 적기

아직 모르는 것: 글꼴(Pretendard)을 위젯에도 쓸 수 있는지, 사진이 있는 위젯의 메모리 한도, 이 프로젝트에서 빌드가 되는지.
