# 변경 이력

## 형식
`날짜 | 단계 | 내용`

---

## 2026-12-31 | 내보내기 | fix(export): 사진이 아주 많으면 기록을 모으다가 앱이 꺼지던 것 → Firestore가 연결 하나로 받은 글자를 모두 들고 있다가 2억 6,800만 자에서 멈춘 것이라, 3천만 자마다 연결을 새로 맺음(BR-3). iPhone에서 "파일에 저장"을 누르고 곧바로 바깥을 누르면 앱을 다시 켤 때까지 "기록을 모으고 있어요"에 멈추던 것 → 공유 창이 답 없이 닫힌 것으로 보고 끝냄(BR-5). 이어져 있는데 답만 오지 않으면 2분 뒤 다시 읽음(BR-2). iPhone 시뮬레이터에서 큰 사진 1,013장(374MB)까지 저장해 서버와 견줌. 안드로이드는 고친 뒤로 아직 보지 못함

## 2026-12-30 | 내보내기 | fix(export): 찍은 사진이 스물몇 장만 넘어도, 또는 대화가 1,000개만 넘어도 기록을 내보내지 못하던 것 → 전체를 메모리에 모으지 않고 읽은 만큼 파일에 이어 적음. 설정, 연결 끊기, 계정 삭제에서 모두 됨. 파일의 형식은 그대로고, 상한은 기록과 사진을 합쳐 25,000개(BR-3). 안드로이드의 저장 공간이 모자라면 뒷부분이 빠진 파일을 저장했다고 하던 것을 찾아, 미리 재서 얼마나 비울지 알림(BR-3). 만들다가 앱이 꺼져 남은 파일은 앱을 켤 때 지움(BR-4). 모으는 동안에는 연결 끊기와 계정 삭제를 누를 수 없음(BR-5). 큰 사진 513장(198MB)까지 안드로이드 가상 휴대폰에서 저장해 견줌. iPhone은 아직 보지 못함

## 2026-12-30 | 테스트 | test(integration): 가짜 서버가 어긋난 답을 한 번 보내면 `at-once` 테스트가 세 번 다 실패하던 것 → 다시 돌린 시도도 쉬고 있는 연결을 이어 쓰고 있었다. `at-once`와 `regression-history-order`가 테스트마다 새 연결을 열게 함. 읽는 답 하나를 일부러 깨뜨리면 고치기 전에는 세 번 다 실패했고, 고친 뒤에는 다시 돌린 시도에서 통과함. 앱은 그대로다

## 2026-12-30 | 문서 | docs(ios): 아이폰 출시 준비 확인표의 1~9번을 Mac의 시뮬레이터에서 하고 결과를 적음(`docs/ios.md`). 사진 보관, 사진이 나오는 화면, 시험용 앱, 출시용 앱의 점검, 비어 있던 속도 세 줄. 명령이 다르게 나온 곳을 고치고, 스토어에 낼 때 할 일(오류 기록의 주소에서 커플의 번호 가리기)을 더함. 본 화면 목록, 진행 상황, 시험 수를 지금 것으로 맞춤

## 2026-12-30 | 테스트 | test(integration): 바로 앞의 `tmp` 정리(`e5a862b`) 뒤로 통합 시험 25묶음 가운데 12묶음이 시작하지 못하던 것 → `core/photos/files.ts`가 부르는 `react-native`를 휴대폰이 없는 통합 시험에서는 빈 것으로 바꿈. 앱은 그대로다. 252개 통과

## 2026-12-30 | 로그아웃 | fix(photos): iPhone에서 프로필 사진을 고르면 원본이 앱의 `tmp` 폴더에 남아, 로그아웃하거나 계정을 지워도 사라지지 않던 것 → 올리며 생긴 다른 사본과 같은 때에 지움(BR-S2, ADR-049)

## 2026-12-30 | 탭 | fix(tabs): iPhone에서도 탭을 0.5초 넘게 천천히 누르면 아무 일도 없던 것 → 손을 떼면 바뀜. 안드로이드에서 고친 것과 같은 까닭이라 두 휴대폰에 함께 적용

## 2026-12-30 | 로그아웃 | fix(ios): iPhone에서 로그아웃한 뒤에도 앱 폴더에 대화와 사진이 남던 것 → iPhone이 서버의 답을 파일로 적어 두지 않게 하고, 예전 앱이 적어 둔 것은 켤 때 지움(BR-S2, ADR-049). 안드로이드에서 막은 것과 같은 자리다. 네이티브 설정이라 앱을 새로 빌드해야 적용됨

## 2026-12-30 | 알림 | fix(notifications): 예전 앱의 푸시 토큰 등록이 남은 휴대폰에서 새 앱을 처음 켤 때는 토큰이 여전히 Expo 서버로 나가던 것 → 남은 등록을 알림 부품보다 먼저 비움. 부품은 `core/notifications/expo.ts`로만 쓰고, 직접 부르면 린트가 막음

## 2026-12-30 | 테스트 | test(integration): 두 계정의 통합 테스트가 가끔 5초 동안 말을 받지 못해 실패하던 것 → 구독이 서버와 맞춰 본 뒤에 말을 보냄. 구독을 여는 순간에 저장된 말을 에뮬레이터가 빠뜨린 것이고 앱의 구독은 멀쩡했다. 다시 돌릴 때도 계정이 없는 처음 상태에서 시작하고, 구독이 거절되면 그 까닭이 실패 문구에 나옴

## 2026-12-30 | 문서 | docs(ios): 안드로이드에서 한 출시 준비를 Mac에서 아이폰에도 똑같이 할 수 있게, 남은 일을 명령·나와야 하는 것·통과 기준·안 될 때 할 일로 적음(`docs/ios.md`). Mac에서 이미 한 것과 아직 확인하지 못한 것을 나눠 표시. 런북의 Expo 환경 변수 명령을 지금 것(`eas env:set`)으로 고침

## 2026-12-30 | 문서 | docs(android): 속도를 PC의 메모리가 넉넉할 때 다시 재고(고치기 전과 뒤, 느린 길, 사진을 휴대폰에 남기기 전과 뒤), 가짜 서버에 붙는 시험용 앱을 만드는 법과 가상 휴대폰에서만 사진 보내기가 느린 까닭을 적음. iPhone에서 고친 것을 안드로이드에서 다시 본 결과도 적음. 코드 줄이기(R8)로 켜는 시간이 줄었다던 것은 다시 재 보니 그대로여서 고침(ADR-048)

## 2026-12-30 | 시작 | fix(start): 가장 작은 iPhone에 맞춰 줄인 사귄 날 화면의 간격이 안드로이드에도 적용되어 날짜 줄과 "며칠째"가 붙던 것 → 달력이 펼쳐져 있는 iPhone에서만 줄이고, 달력이 창으로 뜨는 안드로이드는 넉넉한 간격을 지킴

## 2026-12-30 | 로그아웃 | fix(photos): 로그아웃한 뒤에도 휴대폰의 앱 폴더에 사진이 남던 두 곳을 막음(BR-S2, ADR-049). (1) 안드로이드가 서버의 답을 10MB까지 파일로 적어 두던 것. 대화와 사진이 그대로 들어 있었다. (2) 사진을 고르고 찍고 줄일 때마다 생기는 사본이 쌓이던 것. 두 휴대폰 모두 앱을 켤 때와 계정·연결이 바뀔 때 지움

## 2026-12-30 | 모든 사진 | feat(photos): 앱을 켤 때마다 같은 사진을 서버에서 다시 받던 것 → 한 번 본 큰 사진과 달력 칸의 사진은 휴대폰에 남겨 다시 받지 않음(BR-PV6, ADR-049). 로그아웃, 연결 끊김, 계정 삭제, 다른 커플이 되면 지우고, 200MB를 넘으면 오래 안 본 것부터 지움

## 2026-12-30 | 알림 | fix(notifications): 2026-12-29 전의 앱이 푸시 토큰을 등록해 둔 휴대폰에서 새 앱을 켜면 알림 부품이 푸시 토큰을 다시 만들어 Expo 서버로 보내던 것 → 남아 있던 등록 표시를 앱을 켤 때 비움. 앱을 지워도 키체인에 남는 표시였고, 부품의 끄는 함수는 iPhone에서 거절된다

## 2026-12-30 | 문서 | docs(screens): 안드로이드에 맞춘 뒤의 화면을 iPhone에서 다시 본 결과와 찾아 고친 것, iPhone 출시용 앱의 점검표와 속도, 안드로이드에서 다시 볼 것을 적음. 진행 상황과 시험 수를 지금 것으로 맞춤

## 2026-12-30 | 출시 | fix(ios): 앱의 개인정보 파일에 `expo-file-system`이 쓰는 기능(저장 공간, 사용자가 고른 파일의 날짜)의 까닭이 빠져 있던 것 → `app.json`에 적음. Expo가 미리 만들어 둔 부품은 자기 개인정보 파일을 앱에 넣지 않아서, 그대로 올리면 App Store Connect가 받지 않는다. 패키지가 새 까닭을 밝히면 실패하는 시험을 더함

## 2026-12-29 | 시트 | fix(sheet): 가장 작은 iPhone(SE)에서 자판이 뜨면 시트의 손잡이를 끌 때 알림 센터가 내려와 닫을 수 없고, 저장 단추가 자판에 가려 절반만 보이던 것 → 시트 위를 44만큼 비우고, 아래 여백과 메모 칸의 높이를 줄여 저장까지 보임

## 2026-12-29 | 목록 | fix(list): 휴대폰의 글자를 키우면 목록의 설명과 값이 "2025년 11월 1…"처럼 잘리던 것 → 두 줄까지 늘려 끝까지 보임. 보통 크기에서는 예전처럼 한 줄씩

## 2026-12-29 | 오늘 | fix(today): 오늘 탭을 올리면 흰 시계가 흰 바탕에 묻히고 글이 그 밑으로 지나가던 것 → 커버의 글이 시계에 닿으면 그 자리를 바탕색으로 덮고 시계를 원래 색으로 되돌림. "어디 갈까"의 결과에서 새 일정을 열 때(iPhone)와 오늘 탭에서 새 일정을 열 때(Android)도 흰 바탕에 흰 시계였다(BR-TD9)

## 2026-12-29 | 채팅 | fix(chat): 맨 아래를 보고 있는데 상대가 사진을 여러 장 보내면 목록이 중간에 멈추고 "새 메시지"가 남던 것, 사진이 올 때마다 그 단추가 번쩍이던 것 → 맨 아래를 보는 동안은 얼마나 밀리든 끝까지 내려가고, 내려가는 동안에는 단추를 띄우지 않음(BR-16). 두 대로 사진을 주고받다 찾음

## 2026-12-29 | 시작 | fix(start): 사귄 날을 고르는 화면의 간격을 줄여, 가장 작은 iPhone(SE)에서도 며칠째인지가 "다음" 단추 뒤로 숨지 않고 한 번에 보이게 함

## 2026-12-29 | 사진 | fix(photos): iPhone에서 올린 사진의 맨 아래나 오른쪽 끝에 가는 흰 줄이 남던 것 → 줄인 두 변을 모두 정수로 정함. 가로세로 비율이 4:3이나 1:1이 아닌 사진(잘라 낸 사진, 화면 캡처)에서 생겼고, 이미 올린 사진의 줄은 그대로 남음

## 2026-12-29 | 오늘 | fix(today): 앱을 켤 때마다 맨 위에 "상"과 "나"가 한순간 스쳐 가고, 커버 사진이 나오면서 아래가 밀려나던 것 → 커버 자리를 먼저 두고 그 자리에 나옴. iPhone 화면을 녹화해 찾음

## 2026-12-29 | 설정 | fix(settings): 로그아웃 확인 창의 "취소"를 다른 확인 창과 같은 "그만두기"로

## 2026-12-29 | 빙고, 일정 | fix(sheet): 자판이 떠 있을 때 빙고 칸의 "항목 고치기"와 일정의 "처음으로 남기기"에서 저장을 두 번 눌러야 하고 끌어내려도 닫히지 않던 것 → 한 번에 됨. 시트가 스크롤 안에 있어 첫 누름을 바깥 스크롤이 가져갔다. 화면 테스트의 누르기 도구도 실제 휴대폰처럼 바꿔 다시 생기면 잡힌다

## 2026-12-29 | 테스트 | test(integration): 통합 테스트의 계정 지우기가 이 Mac에서 네 번에 한 번꼴로 실패하던 것 → 통과. Firestore 에뮬레이터가 조회 여러 개에 한꺼번에 답할 때 어긋난 바이트를 보내는 것이라 앱과 규칙의 문제는 아니다. 그 테스트는 하나씩 묻게 하고, 나머지는 실패하면 두 번까지 다시 돌린다

## 2026-12-29 | 문서 | docs(android): 안드로이드로 만들고, 가상 휴대폰에서 시험하고, 출시하는 순서와 사용자가 할 일을 정리(`docs/android.md`, ADR-048). Play 스토어 기준은 공식 문서에서 확인. iPhone에서 다시 볼 것은 `tasks/screens-checked.md`

## 2026-12-29 | 탭 | fix(tabs): 안드로이드에서 탭을 0.5초 넘게 천천히 누르면 아무 일도 없던 것 → 손을 떼면 바뀜. 길게 눌러 하는 일이 없는데도 길게 누른 것으로 쳐서 누름이 사라지고 있었다

## 2026-12-29 | 모든 글 | fix(text): 안드로이드에서 "지난 고마움" 같은 짧은 제목이 자리가 넉넉한데도 두 줄로 떨어지던 것 → 한 줄. 안드로이드가 글자 사이를 띄운 글의 폭을 모자라게 재서, 안드로이드에서는 띄우지 않고 초대 코드에는 줄 전체를 줌

## 2026-12-29 | 설정 | fix(export): Android 10에서 기록을 "다운로드" 폴더에 저장하면 "내보내지 못했어요"가 나오던 것 → 저장됨

## 2026-12-29 | 안드로이드 빌드 | fix(android): Android 10과 11에서 화면 아래에 단추 세 개를 쓰면 목록의 글이 단추와 겹쳐 보이던 것 → 단추 뒤에 반투명한 띠를 둠. 시작 그림 라이브러리가 꺼 둔 것을 다시 켬

## 2026-12-29 | 알림 | fix(notifications): 안드로이드에서 "1시간 전" 알림이 울리기 전에 앱을 열면 그 알림이 사라지던 것 → 남겨 둠(BR-14). 안드로이드는 정한 시각에서 한 시간까지 늦게 울리는데, 앱이 이미 지난 알림으로 보고 거두고 있었다. 가상 휴대폰에서 정한 시각이 지난 뒤 앱을 열었고, 2분 38초 뒤에 울리는 것을 확인

## 2026-12-29 | 설정 | fix(export): 기록 내보내기가 사진을 한 장씩 차례로 읽어 오래 걸리던 것 → 스무 장씩 함께 읽음. 작은 사진 120장쯤에 20초 → 9초(안드로이드 가상 휴대폰, 2026-12-29 메모리가 넉넉할 때 다시 잼)

## 2026-12-29 | 우리 | fix(album): 지난 사진 묶음을 하나 찾고 나서 다음 것을 찾느라 늦게 채워지던 것 → 여러 주와 달을 한꺼번에 물음(BR-AL3)

## 2026-12-29 | 오늘 | fix(today): 앱을 켤 때 "오늘 할 것"이 꺼 둔 기능을 다 읽은 뒤에야 읽기 시작하던 것 → 함께 읽기 시작함(BR-TD3)

## 2026-12-29 | 모든 사진 | fix(photos): 안드로이드에서 사진이 한 장마다 0.3초에 걸쳐 천천히 나타나 목록이 느려 보이던 것 → 바로 보임. 사진은 모두 `design-system/Picture`로 그리고 린트가 지킴

## 2026-12-29 | 안드로이드 빌드 | chore(android): 출시용 AAB와 APK를 만드는 설정을 넣음(ADR-048). 서명 정보는 저장소 밖에서 읽고, 쓰지 않는 자바·코틀린 코드를 빼고, 달력·시계·확인 창의 색을 앱에 맞추고, 알림 아이콘과 한 가지 색 아이콘을 넣고, 쓰지 않는 권한과 휴대폰 백업을 뺌

## 2026-12-29 | 도구 | chore(scripts): `check:release`가 iPhone과 안드로이드 묶음을 모두 봄. 지어낸 기록 채우기(`seed-emulator`)를 Windows에서도 쓸 수 있게 함. Windows에서 받은 규칙 파일은 줄바꿈이 달라 실패하던 통합 테스트 하나를 고침

## 2026-12-29 | 모든 화면 | feat(android): 가상 휴대폰(Android 16)에서 네 탭, 기능 화면, 설정, 가입과 연결을 눌러 보고 고침. (1) 자판이 글 칸을 가리거나, 내려간 뒤 아래가 비던 것. (2) 화면을 열 때 머리말이 시계와 겹쳤다가 내려오던 것. (3) 한국어가 낱말 가운데서 끊기고 굵은 제목이 다른 글꼴로 나오던 것. (4) 사진을 고를 때 단추 네 개 가운데 하나가 빠지던 것 → 앱의 시트로 물음. (5) 확인 창의 단추가 영어로 나오고 뒤로 가기로 닫히지 않던 것. (6) 뒤로 가기가 가입의 앞 단계로 가지 않고 화면째 닫던 것. (7) 마지막 사진을 지우면 검은 화면이 남던 것. (8) 코드 칸에 숨긴 글자가 비치고, 비밀번호를 보이게 하면 한글 자판이 나오던 것. (9) 사귄 날 화면에 들어가자마자 달력 창이 뜨던 것. (10) 달력·빙고 칸의 사진이 사라지거나 흰 금이 보이던 것. (11) 지도 앱이 없으면 장소를 눌러도 아무 말이 없던 것. iPhone이 받는 값은 그대로 둠

## 2026-12-29 | 설정 | feat(export): 안드로이드에서도 기록을 파일로 저장함. 고른 폴더에 바로 적고, 다 적지 못하면 남은 조각을 지움

## 2026-12-29 | 알림 | feat(notifications): 안드로이드 휴대폰 설정에서 "일정"과 "오늘 할 것" 알림을 따로 끌 수 있게 나눔

## 2026-12-29 | 도구 | fix(demo): 시뮬레이터가 모두 꺼져 있을 때 `npm run demo`가 앱이 없는 iOS 27.3의 iPhone 17e를 골라 멈추던 것 → 앱이 깔린 것을 고름. 개발용 경고 띠가 첫 화면의 "이미 계정이 있어요"를 덮던 것 → 띄우지 않음

## 2026-12-29 | 문서 | docs(tasks): 마지막 코드로 다시 돌린 검사 결과를 적음. 단위·화면 867, 통합 252, 화면 흐름은 개발 빌드(iOS 26.5)와 배포용 코드(iOS 27.3)에서 9/9

## 2026-12-29 | 저장하는 모든 화면 | fix(late-save): "저장하지 못했어요"가 나온 뒤에도 Firebase가 8초쯤 뒤에서 다시 해 보다가, 그사이 고쳐 새로 저장한 것을 옛 글로 덮을 수 있던 것 → 화면이 그만두면 다시 하기도 멈춤(`stopRetrying`, ADR-047). 일정은 제목만 고칠 때도 트랜잭션으로 적어 대기열에 남지 않게 함

## 2026-12-29 | 설정 | fix(password): 비밀번호가 바뀌었는데 답만 끊긴 뒤 다시 누르면 "지금 비밀번호가 맞지 않아요"가 나오던 것 → 이미 새 비밀번호면 바꾼 것으로 침(BR-PW1)

## 2026-12-29 | 모든 화면 | fix(routes): 잘못된 링크로 열면 영어로 된 검은 화면이 나오던 것 → "앱에 없는 화면이에요"와 돌아가기(BR-TB3). 뒤늦게 닿은 저장과 새 화면을 시뮬레이터에서 확인

## 2026-12-29 | 연결·계정 | fix(connect): 상대의 코드를 넣다가 끊겼을 때를 마저 고침. (1) 넣는 사이 거둔 내 코드가 살아 있는 것처럼 보이던 것 → 모르면 모른다고 하고 인터넷이 돌아오면 다시 읽음. 이미 이어져 있었으면 그때 다음 걸음으로 감. (2) 늦게 온 답이 지난 걸음으로 되돌리거나 바뀐 계정에 적히던 것, 되돌린 연결에 사귄 날을 다시 묻던 것 → 한 번만, 그 계정에만, 처음 이어졌을 때만. (3) 계정 삭제가 끊겨 실패한 뒤 상대가 끊은 것을 모르던 것 → 인터넷이 돌아오면 확인

## 2026-12-29 | 한 마디·고마움·어디 갈까·빙고·일정 | fix(late-save): 저장하는 중에 끊겨 "못 했어요"가 나온 것이 실제로는 닿았거나 나중에 닿을 때를 마저 고침. (1) 보내지 못한 한 마디가 인사를 바꿔 보거나 다시 열면 보낸 것처럼 보이던 것, 닿은 뒤에도 "보내지 못했어요"가 남던 것 → 닿은 것만 보낸 것으로 보이고, 뒤늦게 닿으면 실패 표시가 걷힘(고마움도 같음, `useDailyText`). (2) 못 적었다고 한 후보가 닿은 뒤 다음 곳을 적으면 앞의 후보가 바뀌던 것 → 둘 다 남음. (3) 함께 시작해 라운드가 둘이 됐을 때 상대가 이미 고른 쪽을 버리던 것 → 고른 쪽을 남김. (4) 못 시작했다고 한 빙고판·못 저장했다고 한 일정을 다시 누르면 그사이 상대가 채운 칸과 붙인 사진이 지워지던 것 → 그대로 둠. (5) 저장하는 사이 알림을 눌러 다른 화면이 열리면 그 화면이 닫히던 것 → 폼으로 돌아왔을 때 폼이 닫힘(`useClose`). 시험용 가짜 서버를 실제처럼 엄하게 바꿈: 끊긴 동안의 쓰기는 끝나지 않고 트랜잭션은 한꺼번에 보이거나 실패하며 오류에 코드가 붙음

## 2026-12-29 | 기록·밥·일정 | fix(retry): 마지막 검토에서 찾은 여섯 가지를 고침. (1) 저장하는 중에 끊겨 "다시 눌러 주세요"가 나온 뒤 시킨 대로 누르면, 뒤늦게 닿은 하트·찜·"받았어요"가 거꾸로 풀리던 것 → 하려던 대로 다시 저장. (2) 못 했다고 한 고치기가 서버에는 닿았는데 처음 값으로 되돌려 저장하면 "저장됨"이라 하고 아무것도 적지 않던 것(일정, 처음 한 것들·플레이리스트·위시리스트) → 앞에서 저장하려 했던 칸도 적음(`components/form/useTried.ts`). (3) 지난 일정에서 "처음으로 남기기"를 쓰는 사이 첫 사진이 올라오면 폼이 사라져 쓰던 글을 잃던 것. (4) 밥 사진을 올리는 동안 다시 찍으면 새 사진이 말없이 버려지던 것. 회귀 테스트 7건.

## 2026-12-29 | 칭찬 저금통 | fix(compliment): (1) 칭찬을 읽는 사이 새것이 오면 읽던 것이 바뀌고 새것이 저절로 읽음이 되던 것 → 보던 것은 그대로 두고 눌러야 열림. (2) 아직 열지 않은 칭찬의 글이 아래 목록과 우리 탭의 줄에 잠깐 보이던 것 → 열기 전에는 어디에도 글이 없음. (3) 목록을 늘려 읽는 동안 개수가 줄어 보이던 것(플레이리스트도 같음, `useGrowing`)

## 2026-12-29 | 자기 전 한 마디 | fix(night-message): (1) 답을 기다리는 동안이나 중간에 끊겨 보내지 못했을 때도 내 줄이 보낸 것처럼 바뀌고 입력창이 사라지던 것 → 서버에 닿은 뒤에 바뀌고, 못 보내면 쓴 말과 까닭이 남음. (2) 자정부터 새벽 5시까지 어제의 아침 인사가 위에도 지난 목록에도 없던 것 → 위에 나온 인사만 빼고 모두 지난 한 마디에 나옴

## 2026-12-29 | 두 사람이 함께 | fix(sync): 두 사람이 같은 순간에 누르면 늦은 쪽이 거의 매번 "저장하지 못했어요"를 보던 것을 고침. 어디 갈까의 고르기·뽑기·그만두기, 같은 일정 사진과 같은 일정 지우기가 그랬음(실제 규칙으로 잰 결과 고르기 25번 중 23번). 규칙이 거절하면 새로 읽고 한 번 더 함(`core/utils/transact.ts`, ADR-047). 어디 갈까에서 함께 고친 것: 함께 시작하면 라운드가 둘 생기던 것, 후보를 적은 직후 "이미 있어요"와 "상대가 새로 시작했어요"가 잠깐 보이던 것, 라운드가 시작되면 적던 후보가 사라지던 것, 후보를 이어서 지우면 두 번째가 무시되던 것. 둘이 함께 누르는 통합 시험을 `at-once.test.ts`에 모음

## 2026-12-29 | 모든 화면 | feat(crash): 화면을 그리다 멈춰도 앱이 꺼지지 않고 "화면을 열지 못했어요 · 다시 열기"를 보여 줌(BR-TB4). 까닭은 오류 기록에 남김. 탭에서 멈추면 탭만, 그 밖에서는 앱 전체를 다시 엶.

## 2026-12-29 | 시작·연결·설정 | fix(connect): 두 사람이 같은 때에 누르거나 답이 끊겼을 때의 문제 열한 가지를 고침. (1) 서로의 코드를 함께 넣으면 거둔 코드를 살아 있는 것처럼 보여 주던 것. (2) 이어졌거나 코드가 만들어졌는데 답만 끊기면 실패로 멈추던 것 → 서버에 남은 것을 다시 보고 이어 감. (3) 만들어 둔 코드를 읽지 못하면 "코드 만들기"를 보여 줘 보내 둔 코드를 죽이게 하던 것. (4) 커버를 고르는 사이 상대가 먼저 걸면 화면이 바뀌던 것, 늦게 끝난 저장이 다음 걸음을 건너뛰던 것. (5) 둘이 함께 끊으면 두 휴대폰이 서로 다른 사람을 끊은 사람으로 알던 것. (6) 계정 삭제의 첫 단계에서 답만 끊기면 끊긴 연결에 남던 것. (7) 프로필·사귄 날·비밀번호를 저장하는 사이 밀어서 나가면 그 앞의 화면까지 닫히던 것. (8) 지우다 만 계정에서 로그아웃할 때의 말.

## 2026-12-29 | 사진 고르기 | fix(photos): (1) 10비트 HEIC 사진(HDR 화면 캡처, 다른 카메라)을 올릴 수 없던 것 → 앨범에서 JPEG로 받음(시뮬레이터에서 고치기 전과 뒤를 비교해 확인). (2) 고른 사진을 받지 못하면 "앨범을 열지 못했어요"라고 하거나 아무 말이 없던 것 → "사진을 가져오지 못했어요"와 할 일. (3) 일정 상세를 떠난 뒤 여러 장이 실패하면 창이 장마다 뜨던 것 → 끝나고 한 번, "다시 올리기"를 누르면 그 사진들을 이어 올림. 그 사이 일정이 지워졌으면 알리지 않음.

## 2026-12-29 | 쌓는 기록 | fix(records): 둘이 함께 쓰는 기록에서 상대의 것을 덮거나 지우던 문제를 고침. (1) 고치면 모든 칸을 옛 값으로 덮던 것 → 바뀐 칸만 적음. (2) 그 사이 상대가 지운 기록을 고치면 다시 생기던 것 → "그 사이 지워진 기록이라 고칠 수 없어요". (3) 우리 탭의 낡은 목록에서 처음 한 것들의 사진을 지우면 상대가 바꿔 단 새 사진이 지워지던 것 → 보고 있던 그 사진만 지움. (4) 같은 일정을 둘이 함께 "처음 한 것들"에 남기면 두 개가 되던 것 → 하나만 남고 늦은 쪽에 알림. (5) 일정 사진이 오기 전에 누르면 사진 없이 열리던 것.

## 2026-12-29 | 사진·밥 | fix(photos): 사진과 밥 기록에서 찾은 문제를 고침. (1) 사진을 한 번 못 읽으면 화면을 나갔다 와야 다시 읽던 것 → 잠깐 기다려 다시 읽고, 인터넷이 돌아오면 스스로 읽음. (2) 크게 보기에서 확대한 채 지우면 다음 사진으로 넘어가지 않던 것, 다시 읽은 뒤에도 저장이 꺼져 있던 것, 끊긴 채 "대표 사진"을 누르면 세 버튼이 잠기던 것. (3) 우리 탭의 "+N"이 낡고, 하루에 여러 장이면 방금 올린 사진이 뒤로 밀리던 것 → 같은 날은 나중에 올린 것부터(`album` 인덱스 하나 추가, 운영 미배포). (4) 어제 올리지 못한 밥 사진을 오늘 다시 올리면 오늘 것이 되던 것, 화면을 나가면 못 올린 사진이 사라지던 것(BR-DF8).

## 2026-12-29 | 채팅 | fix(chat): 연결이 불안할 때의 동작 일곱 가지를 고침. 올려 보다가 보내면 보낸 말이 반쯤 가려지던 것(시뮬레이터에서 확인), 사진을 고르는 사이에 연결이 돌아오면 끝내 보내지 않던 것, 여러 장을 보내다 끊기면 차례가 바뀌던 것, 새 말 몇 개만 읽은 순간에 "오늘 대화를 시작했어요"가 나오던 것, 빈 대화가 이어진 뒤에도 "인터넷에 연결되면"이 남던 것, 이전 대화를 읽지 못하면 끝없이 다시 읽던 것, 읽는 중에 고정한 말을 누르면 엉뚱한 시트가 열리던 것.

## 2026-12-29 | 이름과 사진 | fix(members): 인터넷 없이 켜면 두 사람의 이름과 사진이 "나"·"상대방"으로 바뀌고, 이 기기에 남겨 둔 값까지 지워지던 것을 고침. Firestore 는 확인하지 못한 문서를 "없음"으로 알리는데 그것을 빈 이름으로 읽었음. 테스트의 가짜 서버가 인터넷 없이 켠 상태(`startOffline`)를 흉내 내게 함.

## 2026-12-29 | 문서·도구 | docs(tasks): 앱을 한 번에 켜서 눌러 보는 `npm run demo`와 화면마다 볼 것, 실제 아이폰에서 보기 전에 할 일을 정리(`tasks/look-around.md`). 본 화면 목록(`tasks/screens-checked.md`)을 남기고, `tasks/current.md`는 지금 상태와 다음에 할 일만 두고 지난 기록은 `docs/_archive/progress-2026.md`로 옮김.

## 2026-12-29 | 설정 | fix(settings): 알림 허용을 방금 거절한 사람에게 "설정에서 알림을 허용해 주세요" 창을 또 띄우던 것을 없앰. 스위치 위의 "기기 설정에서 알림이 꺼져 있어요 · 설정 열기" 줄로 충분함.

## 2026-12-29 | 어디 갈까 | feat(vote): 먼저 고르고 기다린 사람이 결과가 나온 것을 알 수 있게, 못 본 결과가 있으면 캘린더의 "어디 갈까" 줄에 코랄로 "결과가 나왔어요"를 보임. 보고 돌아오면 사라짐.

## 2026-12-29 | 배포용 빌드 | fix(release): 배포용 코드를 iOS 27.3 시뮬레이터에서 처음으로 끝까지 돌려 보고 찾은 두 가지. (1) 계정을 지우는 도중 연결을 한순간 놓치면 "마저 지우기"로 멈추던 것을 묻지 않고 이어서 지우게 함. 지난 기록·지난 대화·기록 내보내기의 읽기도 같게 함(`steadily`). (2) 배포용 컴파일러가 `조건 ? { k: await … } : …`의 값을 잃어버리는 버그를 확인. 지금 앱에는 이 모양이 없고, 앞으로 들어오지 못하게 린트 규칙과 `npm run check:release`로 막음(ADR-045).

## 2026-12-29 | 화면 상태 | fix(states): 두 사람의 정보를 읽지 못하면 오늘 탭·오늘의 고마움·사귄 날·프로필·커버 화면이 불러오는 모습에서 멈추거나 눌러도 소용없는 단추를 보여 주던 것을 "불러오지 못했어요 · 다시 시도"로 바꿈. 칭찬 저금통과 우리 탭이 읽지 못한 뒤에도 기다리는 모습을 함께 그리던 것, 빈 사진 묶음의 안내 위치도 고침. 기록이 없을 때, 읽기가 막혔을 때, 인터넷 없이 처음 열 때, 카메라·사진 권한을 거절했을 때를 시뮬레이터에서 화면마다 확인.

## 2026-12-29 | 보안 규칙 | fix(rules): 규칙을 따로 검토해 찾은 구멍을 막음(ADR-044, 저장소에만). 깨진 값으로 상대의 앱을 멈추게 하기, 남의 하루 자리 차지하기, 이어진 채로 새 연결 만들기, 큰 문서 만들기, 남의 이름으로 적기. 이전 앱 99가지와 새 앱 77가지의 저장·읽기는 그대로 되는 것을 확인. 앱도 읽지 못하는 기록은 그것만 빼고 그림.

## 2026-12-29 | 켜는 화면 | fix(splash): 휴대폰이 어두운 화면일 때 앱을 켜면 흰 화면이 먼저 번쩍이던 것을 고침. 켜는 화면에도 어두운 바탕을 둠.

## 2026-12-29 | 작은 폰·큰 글자 | fix(a11y): 작은 폰(SE)에서 자판을 열면 가입 화면의 "모두 동의"가 버튼 뒤로 숨어, 다 적어도 버튼이 눌리지 않는 까닭을 알 수 없던 문제를 고침. 글자를 모두 `design-system/Text`로 그려 한국어를 낱말 가운데서 끊지 않고, 큰 글자 설정에서 머리말·알약·달력 칸이 넘치지 않게 함(린트로 지킴).

## 2026-12-29 | 화면 흐름 자동 확인 | test(e2e): 예전 탭과 막아 둔 계정을 쓰던 Maestro 흐름(`.maestro` 25개, `e2e` 15개와 그 화면 사진)을 지우고 새 화면의 아홉 흐름으로 다시 씀. 로컬 에뮬레이터의 가짜 계정으로 `npm run e2e` 하나로 돎(docs/runbook.md 11절). CI에는 넣지 않음(ADR-015 보충). 돌리는 동안에는 개발 빌드의 경고 띠를 띄우지 않음. 띠가 화면 아래의 버튼을 덮어 누름을 가로챔.

## 2026-12-29 | 개발 환경 | chore(dev): 개발 빌드를 켤 때마다 경고 띠가 탭을 덮던 것을 없앰(시작 기록을 경고가 아닌 정보로 남김). 가짜 데이터를 다시 채우면 고르기 결과가 다시 보임.

## 2026-12-29 | 화면 읽기 | fix(a11y): 화면을 소리로 읽을 때 빠지던 것 셋을 고침. 오늘 탭의 내 한 줄은 적은 말과 "고치기"까지, 줄 끝의 점은 "새로 온 것"으로, 밥 사진은 하트를 남겼는지·받았는지까지 읽음.

## 2026-12-29 | 시트 | fix(sheet): 손잡이를 끌어내려도 시트가 닫히지 않던 것을 고침(Modal이 누름을 먼저 차지해 손잡이에 차례가 오지 않았음). 앱을 켠 뒤 처음 여는 시트가 가끔 배경만 어두워지고 화면 밖에 남던 것은 움직임을 Reanimated로 옮겨 고침. 고치기 전에는 새로 켠 열네 번에 한 번꼴로 났고, 고친 뒤에는 스무 번 켜서 기록을 적고 열고 지우는 동안 나지 않음. 화면 읽기의 닫는 손짓으로도 닫힘.

## 2026-12-29 | 앱을 켤 때의 모습 | fix(start): 켤 때마다 도는 표시가 스친 뒤 오늘 탭이 오른쪽에서 밀려 들어오던 것을 고침. 갈 곳을 알 때까지 시작 그림을 두고(2초까지) 첫 화면은 그 자리에 나타남. 시뮬레이터에서 앞뒤 영상으로 확인.

## 2026-12-29 | 운영 배포 전 확인 | docs(deploy): 휴대폰에 깔린 이전 앱(1e49f6e)의 저장·읽기 100가지가 새 규칙에서도 그대로인 것과, 새 앱의 77가지 가운데 31가지가 지금 운영 규칙에서 막히는 것을 에뮬레이터로 확인. 규칙과 인덱스를 먼저 배포한 뒤 새 앱을 설치해야 함(tasks/deploy-check.md). 배포는 하지 않음.

## 2026-12-29 | 위젯 조사 | docs(widget): SDK 56의 expo-widgets로 만들 수 있음을 확인하고 담을 것과 필요한 허락을 tasks/widget.md에 정리. 패키지는 설치하지 않음.

## 2026-12-29 | 결함 24: 누르는 영역 | fix(a11y): 두 칸 고르기("월·주", "밝게·어둡게" 등)의 폭과 한 줄 말풍선의 높이를 44pt로 넓힘. 모든 화면의 누를 수 있는 것을 시뮬레이터에서 재어 나머지는 44pt 이상이고 이름이 있음을 확인. 결함 30건 정리를 마침.

## 2026-12-29 | 화면 개편 7: 채팅 동작과 햅틱 | feat(chat): 채팅을 다시 만듦. 이어 보낸 말을 묶고 시각은 끝에 한 번, 내 마지막 말에 "읽음", 머리말에 상대의 오늘 한 줄. 말풍선을 길게 눌러 하트·복사·고정을 하고, 고정한 말을 누르면 거기까지 이어 읽어 감. 올려 보는 중에는 보던 자리를 지키고 "새 메시지"를 띄움. 사진은 열 장까지 골라 순서대로 보내고, 대화에는 메시지에 든 작은 사진만 그림(ADR-043). 끊긴 동안의 말과 사진은 연결되면 보내고, 보내지 못한 것은 그 자리에서 다시 보내거나 지움. 자판이 떠 있을 때 사진 메뉴를 열면 자판이 다시 올라오던 문제를 고침. 보안 규칙(messages의 자기 하트만 고치기)은 저장소에만 있음.

## 2026-12-29 | 화면 개편 6: 시작과 설정 | feat(start): 가입부터 커버 사진까지 다섯 걸음의 시작 흐름을 만듦. 앱을 닫아도 마친 걸음부터 이어지고, 유효한 초대 코드를 다시 보여 줌. 비밀번호 바꾸기와 재설정 메일을 넣음. 설정을 우리·화면·알림·계정으로 나누고 화면 모드에 "기기 설정"을, 알림에 휴대폰마다 고르는 시각과 오늘 할 것 알림을 더함. 끊은 연결은 두 사람 모두 새로 연결하기 전이면 되돌릴 수 있고(ADR-040), 계정을 지우면 내가 남긴 것까지 지움(ADR-041). 화면은 스스로 옮기지 않고 상태를 따라감(ADR-042). 푸시 토큰 저장과 저녁 8시 컨디션 알림을 없앰. 앱의 언어를 한국어로 정함(다시 빌드해야 반영). 보안 규칙(되돌리기, 지우는 동안 내 것 지우기)은 저장소에만 있음. home.md를 notifications.md로 합침.

## 2026-12-29 | 화면 개편 5: 쌓는 기록 | feat(records): 처음 한 것들·데이트 빙고·플레이리스트·칭찬 저금통·선물 위시리스트를 다시 만듦. 다섯 화면 모두 시트에서 보고 고치고 지우며, 처음 한 것들·빙고 칸·위시에 사진 한 장을 붙임. 빙고는 함께 채우는 한 판으로 줄이고 옛 판은 지난 판에서 봄. 지난 일정을 처음 한 것들에 남기고(ADR-039), 칭찬은 하나씩 열거나 꺼내 보고, 찜은 상대가 읽을 수 없는 문서에 둠. 키보드가 시트와 모달의 입력을 가리던 문제를 고침. 보안 규칙(firstMoments·playlistSongs·wishlistItems·wishHolds)과 인덱스 1개는 저장소에만 있음.

## 2026-12-28 | 화면 개편 4: 캘린더·일정·어디 갈까 | feat(calendar): 캘린더의 보기 다섯을 달력 하나(월·주)와 유형 칩으로 접고, 날짜 칸에 대표 사진을 채움. 일정에 시각·알림(전날 저녁 9시, 1시간 전)·대표 사진을 더하고 사진을 여러 장 골라 한 번에 올림. 저장이 안 되면 기다리지 않고 알림. "둘다좋아"를 "어디 갈까"로 바꾸고 그만두기·둘로 다시·하나 뽑기·못 본 결과를 넣음. 쓰지 않게 된 react-native-calendars를 뺌. 보안 규칙(calendarEvents의 새 칸, voteSessions)은 저장소에만 있음.

## 2026-12-28 | 개편 묶음 2·3 마무리 | fix(redesign): 끊김 띠가 제목과 뒤로 버튼을 덮던 문제(머리말 아래로 옮김), 인터넷 없이 열면 있는 기록을 "없음"으로 보이던 문제(한 번 읽기를 getDocsFromServer로, 돌아오면 스스로 다시 읽음, 린트로 막음), 저녁에 내 상태를 남길 길이 없던 문제, 어두운 화면의 스위치 색과 정렬(design-system/Toggle)

## 2026-12-28 | 화면 개편 2·3: 탭 4개와 매일 쓰는 기능 | feat(redesign): 탭을 오늘·채팅·캘린더·우리로 줄이고 컨디션·실험실·설정 탭과 사이드바를 없앰. 오늘 탭은 시간대에 맞는 할 것을 세 개까지, 우리 탭은 사진을 주·달로 묶어 보여 줌(ADR-036). 상태 한 줄·오늘의 밥(카메라, 하트)·자기 전 한 마디(새벽 5시에 하루가 바뀜)·오늘의 고마움(적어야 열림)을 다시 만듦. 공통 사진 보기에 확대·끌어 닫기·저장을 넣음. 기능은 처음부터 켜져 있음(ADR-037). 끊긴 연결의 사귄 날을 바꿀 수 있던 규칙을 막음. 규칙과 인덱스 3개는 저장소에만 있음.

## 2026-12-28 | 화면 개편 1: 프로필과 커버 사진 | feat(profile): 앱에서 바꾼 이름이 로그인할 때마다 되돌아가던 문제를 고치고, 프로필 사진과 커버 사진(둘 중 누구나 바꿈)을 추가. 두 사람 정보는 `core/members`가 한 번만 구독하고 기기에 남겨 켜자마자 그림. 공통 부품(프로필·시트·머리말·목록 줄·칩·햅틱)을 만듦. 보안 규칙(users.photo, couples.coverPhoto·pinnedMessageId)은 저장소에만 있음.

## 2026-12-28 | 개편 준비 | feat(dev): 개발 빌드를 로컬 에뮬레이터에 붙이는 스위치와 가짜 데이터 채우기 추가 — 로그인 뒤 화면 20개를 밝은 모드·어두운 모드로 확인(docs/runbook.md 11절)

## 2026-12-28 | 화면 개편: 크기 | feat(design): 글자를 한 단계 줄이고(본문 16→15, 보조 14→13, 제목 24→22, 큰 숫자 32→34) 누르는 영역·목록 한 줄·프로필·썸네일·커버 크기를 토큰으로 정함.

## 2026-12-28 | 화면 개편 준비 | docs(redesign): 화면별로 확정한 설계를 `docs/specs/`로, 결정을 ADR-033~035로, 작업 순서를 `tasks/redesign.md`로 옮김. `FRONTEND_RULES.md`에서 라이트 전용과 당겨서 새로고침 규칙을 빼고 `tasks/current.md`의 오래된 할 일을 정리.

## 2026-12-28 | 결함 수정 6: 다크 모드 시스템 화면·정리 | fix(theme): 앱을 어둡게 해도 날짜 선택기·키보드·확인 창이 밝게 남던 문제를 고침(다시 빌드해야 반영). 부르는 곳이 없던 Storage 정리 코드와 expo-sqlite를 지우고, 카메라·사진 권한 안내를 우리말로 바꿈. 쓰지 않는 마이크 권한도 뺌.

## 2026-12-28 | 결함 수정 5: 지난 기록 순서 | fix(history): 자기 전 한 마디와 오늘의 밥의 지난 기록이 한 달쯤 쌓이면 최신 기록이 빠지던 문제를 고침. 최신 날짜부터 조회하고 복합 인덱스 2개(nightMessages·foodLogs)를 추가. 인덱스 운영 배포는 하지 않음.

## 2026-12-28 | 결함 수정 4: 오프라인 시작 | fix(auth): 인터넷 없이 앱을 켜면 커플 연결 화면으로 가고 복구되지 않던 문제를 고침. 이 기기가 마지막으로 확인한 연결로 들어가고 인터넷이 돌아오면 다시 확인함. 기억이 없으면 연결 화면 대신 기다리는 화면을 보임.

## 2026-12-28 | 결함 수정 3: 채팅 | fix(chat): 이전 대화를 50개씩 이어 볼 수 있게 하고, 안 읽은 수를 사람별 마지막으로 읽은 시각(새 하위 컬렉션 readStates) 기준으로 바꿔 앱을 꺼 둔 동안 온 메시지도 셈. 오프라인에서 전송 단추가 잠기던 문제, 실패한 글이 쓰던 글을 덮던 문제, 읽는 중에 빈 대화로 보이던 문제를 고침. 규칙 변경은 저장소에만 있고 운영 배포는 하지 않음.

## 2026-12-28 | 결함 수정 2: 자정 넘김 | fix(date): 앱을 켜 둔 채 날이 바뀌면 컨디션 입력 폼과 수정 링크가 함께 사라지던 문제를 고침. 오늘 날짜를 앱이 앞으로 올 때와 자정에 다시 계산해 홈·컨디션·자기 전 한 마디·고마움·밥이 새 날로 갈아탐.

## 2026-12-28 | 결함 수정 1: 달력 날짜 | fix(calendar): 하루의 기준을 KST 하나로 모아 말일·토요일 일정 누락, 새벽에 어제로 잡히는 기본 날짜, 6일씩 넘어가던 주 이동, 선택기에서 고른 날이 하루 밀리는 저장을 고침. 저장 직후 중복 저장도 막음. 결함 30건 대조표 추가(tasks/defects-2026-12-28.md).

## 2026-12-28 | 실기기 제외 후속 보강 | fix(photos): 11-15에 작성한 사진 저장·교체·삭제 트랜잭션과 중복 없는 재시도, 계정·커플 전환 시 캐시 비우기, 해제 뒤 접근·실험 기능 규칙 보강을 검증해 커밋. 단위·화면 282개·통합 131개, 타입·린트 통과. 운영 규칙 배포와 실기기 확인은 미실시.

## 2026-11-07 | 5번 기록 보관 | feat(backup): 무료 수동 JSON 내보내기·사진 누락/용량 제한 안내, 알림 권한과 원격 미지원 구분, 사진 원본·메타·일정 삭제 원자성 보강. 단위·화면 270개·통합 93개, 타입·린트·iOS 번들 통과. 실제 iPhone 파일 저장과 앱 재설치는 미확인.

## 2026-11-06 | 4번 첫 연결 흐름 | fix(couple): 로그인 계정·계정 변경·도움말과 대기 초대 취소를 추가. 단독 초대는 재로그인 후에도 연결 화면에 유지하고, 둘 다 초대한 경우 안전하게 취소 후 합류. 관련 단위 30개·통합 83개 통과.

## 2026-11-06 | 3번 두 계정 검증 | test(couple): 독립 Auth 세션의 두 계정으로 초대·채팅·일정·컨디션·사진·해제·재연결·재로그인·탈퇴 연속 검증 추가. 통합 82개 통과, 실제 기기·네트워크 미확인은 검증 기록에 분리.

## 2026-11-06 | 보안 2번 | fix(auth): 비밀번호 확인 후 원자적 프로필 정리·연결 해제, 마지막 Auth 삭제와 중단 후 재시도를 구현. 사용자 선택에 따라 공유 기록 보존·최소 탈퇴 표식으로 기존 토큰 차단. 화면·안내 일치, Auth 에뮬레이터 검증, 테스트 복사본 제외. 운영 규칙 배포, iPhone 재설치는 미실시.

## 2026-11-06 | 보안 1번 | fix(security): 유효한 현재 초대의 원자적 사용을 서버에서 검증해 초대 없는 합류·만료·사용·재발급 코드 우회를 차단. 관리자 접근 차단 필드·회귀 테스트 추가. 운영 규칙 배포, 노출 테스트 계정 2개 비활성화·토큰 폐기·데이터 접근 차단(기록 보존). 통합 70개·단위 688개 통과.

## 2026-11-06 | 커플 해제·개인정보 접근 | fix(couple): 해제 후 새 연결·재초대와 초대 정리 실패 처리를 수정하고 사용자 연결·활성 멤버 기준으로 Firestore/Storage 접근을 제한. 두 가상 계정·시뮬레이터와 에뮬레이터 테스트로 검증. 운영 규칙·인덱스 배포 및 iPhone 17e 무선 재설치. 실기기 화면과 운영 2계정 흐름은 미확인.
## 2026-11-04 | iOS 27 실기기 실행 | fix(ios): iOS 27에서 UIScene 미적용으로 앱이 즉시 종료되는 문제를 수정. Expo SDK 56용 scene 시작 플러그인과 회귀 테스트를 추가하고 iPhone 17e Release 설치 및 로그인 화면 표시를 확인. 딥링크와 로그인 이후 흐름은 미검증.
## 2026-11-04 | 32차 정리 | docs(tasks): current.md 에 이번 세션 완료 항목과 우선순위별 나중에 할 일(테스트 계정 정리·실사용 계정·무료 실기기 설치·푸시/TestFlight 결정 등)을 정리하고, runbook 8절에 무료 Apple ID 실기기 설치 절차(미실행) 추가.
## 2026-11-04 | E2E 계정 정보 제거 | chore(e2e): 공개 저장소의 Maestro 플로우 4개(e2e_full_a/b, screenshot_full_a/b)에 평문으로 있던 테스트 계정 이메일·비밀번호를 환경 변수(MAESTRO_TWOWO_EMAIL_A 등)로 교체하고 .env.example 에 키 안내 추가. 과거 커밋에는 값이 남아 있으므로 테스트 계정 비밀번호 교체 또는 삭제가 필요(미실시).
## 2026-11-04 | iOS 개발 빌드 복구 (Xcode 27.2) | fix(ios): expo run:ios 가 Xcode 27.2(Swift 6.4)에서 실패하던 문제. ① expo-modules-jsi 56.0.8 의 C 함수 포인터 컴파일 오류(JavaScriptRuntime.swift:219) → SDK 56 패치 일괄 갱신(expo 56.0.24, expo-modules-jsi 56.0.14, react-native-screens 4.26 등 expo install --fix, RN 0.85.3 유지·새 패키지 없음). ② Xcode 27 의 최소 배포 대상 15.0 미만 Pod(Sentry·lottie·RNSVG·ReachabilitySwift) 오류 → 로컬 config plugin plugins/withPodsMinDeploymentTarget.js 로 Pod 배포 대상을 앱 값(16.4)까지 올림. pod install 은 LANG=en_US.UTF-8 필요. tsc·eslint·단위 143 suites·통합 32/32 통과, iPhone 16 시뮬레이터에서 개발 빌드 로그인 화면까지 확인.
## 2026-11-04 | 사진 화면 시뮬레이터 확인 | fix(photos): 일정 사진 뷰어의 닫기 아이콘·쪽수 글씨가 다크 모드에서 검정 배경과 같은 색(text.inverse #111111)이라 안 보이던 문제 → white 토큰. 사진 격자 3열이 flex:1 이라 1~2장일 때 칸이 늘어나던 문제 → 1/3 폭 고정. 채팅 이미지 말풍선의 padding: 0 이 bubble 의 paddingHorizontal/Vertical 에 밀려 사진 둘레에 테두리가 생기던 문제 수정. 회귀 테스트 3건. 시뮬레이터에서 일정 사진 업로드·원본 보기·일정 삭제, 채팅 이미지 전송·표시 확인.
## 2026-11-04 | 색 개편 전 화면 확인 | fix(chat): 내 말풍선을 포인트 색 대신 먹색(text.primary, 다크에서는 밝은 회색)으로, 입력 안내 문구를 '메시지'로. 일정 추가·수정 폼의 취소 글씨를 회색, 저장 글씨를 accent.ink 로, 안내 문구 간결화. 라이트 전 탭·실험실 9개 화면, 다크 홈·설정·컨디션·캘린더·채팅 시뮬레이터 확인.
## 2026-11-04 | 색 개편 보정 | fix(design-system): 포인트 색을 글씨로 쓰는 45곳을 accent.ink(라이트 #C4421C)로 바꿔 흰 바탕 작은 글씨 대비 확보, 스위치 손잡이를 테마와 무관하게 흰색(white 토큰)으로. 라이트·다크 홈·컨디션·캘린더·설정 시뮬레이터 확인.
## 2026-11-04 | 색 개편: 흑백 + 코랄 오렌지 | refactor(design-system): 종이색+로즈 → 흰 바탕·무채색 회색·먹색 글씨 + 코랄 오렌지(#F2603A) 포인트. 다크 모드 무채색화, 기본 테마 orange 추가(저장된 rose 기본값은 v1 마이그레이션으로 이동, 테스트 4건), 앱 아이콘·스플래시 코랄 오렌지로 재생성.
## 2026-11-04 | 사진 Firestore 저장 운영 확인 | fix(daily-food): 빈 끼니 칸의 이전 사진 조회가 foodLogs 규칙상 거부돼 저장이 실패하던 문제 → 조회 실패는 이전 사진 없음으로 처리. photoData 규칙 운영 배포, 시뮬레이터에서 저장·표시·삭제 확인.
## 2026-11-04 | 사진 Firestore 저장 (ADR-032) | feat(photos): Storage 결제 계정 종료로 사진을 Firestore base64 로 저장. core/photos 모듈·PhotoImage 추가, 일정 사진·채팅 이미지·오늘의 밥 저장/표시·삭제 교체, photoData 보안 규칙·통합 테스트, architecture·ADR 갱신. 규칙 운영 배포 전.
## 2026-11-04 | 사진 업로드 RN 오류 수정·규칙 배포 | fix(storage): 채팅 이미지·오늘의 밥 업로드를 uploadBytes(RN 에서 ArrayBuffer Blob 생성 실패) 대신 core/storage uploadJpegFile(REST)로. 회귀 테스트 추가. Firestore·Storage 규칙 pair-38a4e 배포·IAM 부여. Storage 는 결제 계정 닫힘(402)으로 업로드 불가 확인.
## 2026-11-03 | couples 문서 읽기 규칙 강화 | fix(firestore-rules): couples get 을 로그인 사용자 전체 → 멤버 또는 합류 대기(멤버 1명) 커플로 제한. 비멤버의 2인 커플 문서 읽기 차단, 초대 join 트랜잭션 유지. security-rules.test.ts 에 멤버·합류대기 읽기 테스트 추가, 헤더 설명 정정. 통합 27/27 통과. 실제 배포 미실시.
## 2026-11-03 | 단위 테스트 복구 | test(auth): signOut.test.ts 가 firebase/firestore 실제 ESM 을 불러오다 실패하던 문제 → 공용 mock 적용. 단위 테스트 139/139 통과.
## 2026-11-03 | ADR-030 Storage 멤버십 규칙 | fix(storage-rules): isMyCouple 을 isSignedIn 임시값에서 firestore.get() 멤버십 확인으로 교체(타 커플 사진 읽기·쓰기 차단). 에뮬레이터 통합 테스트 storage-rules.test.ts 6건 추가. runbook 에 첫 cross-service 배포·IAM 절차, ADR-030 갱신. 실제 배포 미실시.
## 2026-11-03 | E2E 오늘의 밥 흐름 갱신 | test(e2e): e2e/10 오늘의 밥 단계를 옛 텍스트 입력 방식에서 끼니별 사진 칸 방식으로 재작성(내 점심 칸 → 사진 선택 → 취소), 사진 칸 testID(slot-mine|partner-<끼니>) 추가.
## 2026-11-03 | 커밋 훅 복구 | chore(husky): core.hooksPath 를 husky v9 기본값 .husky/_ 로 재설정(로컬 git 설정). 타입 오류 커밋 차단 확인.
## 2026-11-03 | 앱 아이콘 교체·남은 이모지 정리 | feat(assets): 분홍 그라데이션 하트 아이콘 → 로즈 바탕 '둘.' 글자 마크(iOS·스플래시·안드로이드 적응형·모노크롬·파비콘). fix(push): 푸시 문구 이모지 제거. refactor(bingo): 체크 기호 ✓/✔ → lucide Check. test(e2e): 테스트 입력 데이터 이모지 제거, 닫기 버튼 탭을 testID로(btn-sidebar-close, btn-viewer-close 추가).
## 2026-11-03 | UI 톤 개편 9: 실험 기능 시뮬레이터 확인 후 보정 | refactor(features): 처음 한 것들·칭찬·위시리스트·플레이리스트·둘다좋아 카드→구분선 행, 고마움 카드→머리+구분선 섹션, 오늘의 밥 점선 칸→얇은 실선·흰 날짜 띠 제거, 빙고 함께/개인 토글 무채색 세그먼트, 둘다좋아 대기 배너 분홍 배경 제거, 안내 문구 여백 정렬.
## 2026-11-03 | 상대방 이름 빈 값 수정 | fix(couple): displayName 이 빈 문자열이면 '상대방'으로 대체(resolvePartnerName). "의 메시지"처럼 이름이 빠지던 문제. 회귀 테스트 4종.
## 2026-11-03 | UI 톤 개편 8: 실험 기능 공통 스타일 | refactor(features): 실험 기능 화면의 머리 구분선 hairline, 탭바 배경 제거·활성 색 무채색, 카드 radius md·얇은 테두리, 칩·버튼 알약형→radius md, 자기 전 한 마디 입력 안내 말줄임 제거.
## 2026-11-03 | UI 톤 개편 7: 시뮬레이터 확인 후 보정 | fix(ui): EmptyState inset(화면 가장자리 여백), 캘린더 한국어 로케일·yyyy년 M월, 월/주 토글·오늘 버튼 무채색 사각형, 화살표 무채색, 테마 색 5종 채도 낮춤, 홈 미입력 문구·적기 색 분리, 실험실 머리 구분선 안쪽 정렬.
## 2026-11-03 | 세션 종료 | chore(session): current.md에 UI 톤 개편 결과·미확인(시뮬레이터·E2E)·훅 권한 문제 기록.
## 2026-11-03 | UI 톤 개편 6: 남은 이모지 | refactor(event): 일정 추가·수정·상세 토스트와 안내 문구 이모지 제거, 사진 자리·뷰어 닫기를 lucide 아이콘으로, 컨디션 알림 제목 담백하게.
## 2026-11-03 | UI 톤 개편 5: 실험 기능 9종 | refactor(features): 둘다좋아·자기 전 한 마디·빙고·오늘의 밥·칭찬·위시리스트·플레이리스트·고마움·처음 한 것들의 UI 이모지·권유형 문구 제거, 빠른 문구·예시 칩 이모지 제거, MEAL_EMOJI 삭제(빈 슬롯은 카메라 아이콘), FAB 무채색·카드 그림자→얇은 테두리. e2e·.maestro 라벨 갱신.
## 2026-11-03 | UI 톤 개편 4: 캘린더·일정·채팅·인증 | refactor(ui): 캘린더 유형 이모지→색 점(useDotColor로 홈과 통일), 일정 카드→구분선 행, 장소 핀·사진 이모지 제거, 미사용 TypeStatsBar 삭제, FAB·날짜 아이콘 lucide로, 채팅 구분선형, 연결 축하·로그인 문구 정리. E2E 06 탭 라벨 갱신.
## 2026-11-03 | UI 톤 개편 3: 컨디션·설정·실험실 | refactor(ui): 컨디션 이모지 제거(에너지·기분 세그먼트, 7일 에너지 막대, 오늘 행), 설정 카드→구분선 목록·연필 이모지→변경, 실험실 카드→목록·열기 링크, 레지스트리 설명 문구 정리·오늘의 밥 이름 통일. E2E 08/10 문구 갱신.
## 2026-11-03 | UI 톤 개편 2: 홈·탭 | refactor(home): 인사말·이모지·D-Day 카드 제거 → 오늘 날짜 + 함께한 날, 컨디션·일정을 구분선 목록으로(유형은 색 점), 내 컨디션 미입력 시 적기 링크. 사이드바·탭바 구분선형으로. 스펙 와이어프레임·E2E 05/09 문구 갱신.
## 2026-11-03 | UI 톤 개편 1: 디자인 토대 | refactor(design-system): 로즈 채도 낮춤·종이색 배경, radius 4/6/10/14로 축소, 그림자 약화, label 타이포·hairline·SectionHeader 추가, EmptyState 일러스트 제거·왼쪽 정렬, 일러스트 SVG 3종 삭제.
## 2026-06-22 | E2E 전체 재검증 + ESLint CI 수정 | test(e2e): e2e_full_a(45장)·e2e_full_b(39장) — 빙고·운동탭·컨디션값·히스토리·빈입력·오늘의밥 등 갭 전면 보강. fix(lint): ESLint CI 재발방지 — CLAUDE.md pre-commit에 eslint 추가, ADR-031 문서화.
## 2026-06-20 | Maestro 전체 스크린샷 플로우 완료 | test(e2e): 양계정(A 39장·B 23장) 시뮬레이터 E2E 스크린샷 — DateDecisionScreen testID 추가, gear/비밀번호다이얼로그/키보드 처리 YAML 수정.
## 2026-06-19 | 오늘의 고마움 히스토리 페이지네이션 | feat(daily-gratitude): 히스토리 화면 분리 + 15일 양측 쌍 보기 + 15일씩 더 보기 버튼(limitDays += 15 재조회).
## 2026-06-19 | 오늘의 밥 전면 개편 | feat(daily-food): 이름 변경(오늘 뭐 먹었어→오늘의 밥), 4칸 사진 슬롯(아침/점심/간식/저녁), setMealPhoto/addExtraPhoto, 파트너 위·나 아래, 날짜 목록 히스토리.
## 2026-06-19 | 자기 전 한마디 개선 | feat(night-message): 히스토리 화면(Clock) + 빠른 문구 칩 7종(잘자/아침 탭별).
## 2026-06-19 | 둘다좋아 전체 삭제 | feat(date-decision): Trash2 아이콘 → clearAllCandidates() writeBatch 삭제.
## 2026-06-19 | 둘다좋아 개선 | feat(date-decision): 히스토리 화면(Clock 아이콘) + 예시 제안 칩(가로 스크롤) + 카테고리 탭/칩·다시하기 버튼 제거. getVoteHistory() 추가.
## 2026-06-19 | 개인 빙고 모드 | feat(bingo): 함께/개인 모드 토글, 각자 보드 등록·체크, VS 점수바, 칸 비우기, 번호 위치 미리보기 그리드.
## 2026-06-19 | Maestro E2E 전체 통과 | test: 21개 시나리오 중 19개 PASS (2개는 2nd-device 필요). test_mood_save_a scroll 추가, text-detail-header testID 추가.
## 2026-06-19 | 빙고 멀티보드 | feat(bingo): 최대 3개 동시 활성 보드 + 탭 전환 + "기록으로 넘기기" 강제 완료. BR-1 변경, subscribeActiveBoards, completeBoard 추가.
## 2026-06-19 | 빙고 이전 기록 | feat(bingo): 이전 기록 조회(Clock 아이콘) + 언제든 새 빙고 시작(RefreshCw) + 완료된 빙고판 읽기 전용 뷰. getBoardHistory() + completedAt DESC 복합 인덱스 추가.
## 2026-06-19 | 운동 히트맵 | feat(calendar): 운동 탭 월별 히트맵 달력(3단계 색상) + 월 네비게이션 + 이달/전체/현재연속/최고연속 스탯 + 해당 월 운동 목록.
## 2026-06-19 | 다크모드 전면 수정 | fix(theme): chat·mood·features 11종 static colors → useColors() 전환. react-native-calendars key에 bg.base 추가로 배경 재마운트 보장. dayTextColor 등 4개 theme prop 추가.
## 2026-06-19 | 기념일 마커 | feat(calendar): 만난날·100일·200일·…·1주년·2주년… 달력 날짜칸(작은 텍스트) + 주간 뷰 헤더 chip 표시. Timestamp→Date 변환 버그 수정.
## 2026-06-17 | 런타임 테마 시스템 | feat(theme): accent 6종(rose/coral/violet/blue/green/amber) × 라이트/다크 — buildColors, ThemeContext, useColors 훅, theme.store(AsyncStorage 영속), 31개 컴포넌트 makeStyles 패턴 전환. 설정 화면에 accent picker + 다크모드 스위치 추가.
## 2026-06-17 | 주간 아젠다 뷰 | feat(calendar): WeekStrip을 WeekAgenda로 교체 — 7일 날짜+이벤트 세로 목록, 오늘 강조(배경+chip), 이전/다음 주 탐색, 빈 날 "일정 없음". 테마 시스템 완전 연동.
## 2026-06-17 | 캘린더 포토 썸네일 원형 배경 표시 수정 | fix(calendar): 날짜칸 사진이 원형 배경으로 표시 안 되던 문제 수정 — addDoc→setDoc(문서 ID 일치), toLocalYMD(타임존), photoIds[last](최신 사진), hasThumbnail marking으로 Day 리렌더 보장, marking.selected로 선택 상태 수정. Maestro E2E test_photo_upload PASS, 캘린더 17일 원형 썸네일 확인.
## 2026-06-16 | 캘린더 UX 개선 | feat(calendar): 날짜칸 사진 썸네일 + 점 마커 5개 캡(BR-9) + 주간뷰 토글(월/주) — _CalendarDayCell/_WeekStrip 신규, useEventThumbnails 훅, date.ts 유틸 4종(toYMD/parseYMD/addDays/startOfWeek) 추가.
## 2026-06-16 | 사진 업로드 플로우 회귀 수정 | fix(calendar): PersonBadge 추가로 이벤트 카드 accessibilityText 집계되어 VoiceOver/E2E 텍스트 탭 깨짐 — 배지 accessibilityElementsHidden + 카드 명시적 accessibilityLabel로 수정. Maestro test_photo_upload E2E 재실행으로 발견·검증, PASS.
## 2026-06-15 | Storage 403 + Firestore list 쿼리 수정 | fix(rules): Storage cross-service IAM 미비 → isSignedIn() 임시 대체. Firestore 전 컬렉션(12개) allow get/list 분리(get() list 불가 한계 대응). updatedAt null guard(serverTimestamp 지연). REST 방식 업로드. test_photo_upload PASS.
## 2026-06-14 | invitations 삭제 권한 강화 | fix(security): get(users) 방식 제거 → usedBy 필드 도입. join 트랜잭션에서 usedBy 원자적 표시, 삭제 권한 "발급자 OR 사용자 본인"으로 정확히 제한. 커플 상대방 삭제 경로 차단.
## 2026-06-14 | CI 통합 테스트 전체 통과 | fix(integration): 에뮬레이터 getAfter 교차오염·clearFirestore 경합 해소 — rules 3분리 블록·joinByCode 2단계·maxWorkers:1. 19/19 green.
## 2026-06-14 | 빈 상태 일러스트 | feat(ui): SVG 일러스트 3종(CalendarEmpty/ChatEmpty/ListEmpty) + EmptyState illustration prop + 캘린더·채팅·플레이리스트·고마움 화면 적용.
## 2026-06-14 | App Check | chore(security): App Check DEV debug token 초기화 + ADR-025 (PROD App Attest 로드맵 기록).
## 2026-06-14 | expo-updates OTA | chore(ota): expo-updates 56.0.19 설치 + app.json runtimeVersion(fingerprint) + eas.json preview/production 채널 등록.
## 2026-06-12 | Cloud Functions | feat(functions): 원격 푸시(BR-N1/N2/N3) + 커플 해제 30일 유예 스케줄 정리(BR-D3/D5/D6/D7) — functions/ 신규, firebase.json functions 등록, ADR-024, notifications 스펙.
## 2026-06-12 | 채팅 BR 테스트 | test(chat): BR-1~9 전체 매핑 완성 — subscribeMessages/sendMessage/sendImageMessage/ChatScreen 4파일, security-rules BR-2·4·7 통합 추가. 219 green.
## 2026-06-12 | UX 개선 | feat(ux): DateTimePicker(네이티브 인라인) 날짜 입력 교체 + 채팅 헤더 파트너 닉네임 + 연결 해제 버튼 danger solid 강조.
## 2026-06-12 | P2 마무리 | refactor(calendar): 화면 분할(472→199줄) + subscribeEventsSince limit(200) + usePartnerProfile loading/error + firestore rules title/type 검증.
## 2026-06-12 | P3-A/B 완료 | feat: chat.md 스펙 + FRONTEND_RULES console 정책 + ADR-023 + runbook.md + Sentry 소스맵/release 설정.
## 2026-06-12 | 문서 최신화 | docs: architecture.md userTokens 추가 + users create rule 반영 + ADR-022 + HARNESS ADR 범위 갱신.
## 2026-06-12 | P1 수정 | fix: expoPushToken → userTokens 컬렉션 분리, isMe 전용 rule 추가. 파트너 노출 차단.
## 2026-06-12 | P0 수정 | fix: users create coupleId==null 강제(보안) + ESLint 0 warnings + integration 테스트 withSecurityRulesDisabled 시드 패턴 적용.
## 2026-06-12 | 리팩토링 Block B | refactor(features): useFeatureSettings 훅 — _layout.tsx·lab.tsx subscribeFeatureSettings+useState 중복 제거.
## 2026-06-12 | 리팩토링 Block A | refactor(core): usePartnerProfile 훅(6화면 통합) + tsToDate 유틸(duck-typing) + 테스트 ! non-null 제거. 42/42 green.
## 2026-06-12 | 보안 감사 A·B·C 블록 | fix(security): Firestore rules coupleId위조·커플업데이트·초대삭제 3건 수정+배포 + 통합테스트 8종. fix(ci): jest integration 경로 분리(42/42). fix(hooks): useFirestoreQuery queryKey 의존 배열. perf(firestore): lazy 구독+limit(7/100)+사진탭 range쿼리+FlatList.
## 2026-06-12 | B-side 동기화 E2E 완성 | test: GratitudeDisplay testID(따옴표 텍스트 오탐 우회) + SongCard testID + test_lab_sync_b 섹션 6·7 testID 기반 전환 + test_night_message 멱등성(runFlow+eraseText). 전체 7종(자기전/칭찬/음식/처음/위시리스트/고마움/플레이리스트) PASS.
## 2026-06-12 | 실험실 동기화 E2E | test: overlay-* testID(saving disabled 오탐 제거) + *-ready 가드(coupleId 로딩 대기) + DailyFoodScreen KAV 전환(키보드 덮임) + 카드 testID 4종(food-log-card/moment-card/wishlist-card) + Firestore 복합 인덱스 4종. test_lab_sync_a(A 쓰기) + test_lab_sync_b(B 수신) 전부 PASS.
## 2026-06-11 | 두 계정 E2E 플로우 | test: 탭바 testID 방식 전환 + 한국어 IME 자동완성 차단(날짜 필드 포커스 이동) + netinfo isInternetReachable 오보 수정. Maestro 전체 9종 PASS.
## 2026-06-11 | 실험실 2차 품질 | feat: Maestro E2E 7종(night-message/compliment-jar/daily-food/first-moments/gift-wishlist/date-decision/couple-bingo) + 7개 화면 testID + GratitudeScreen KAV + night-message 스펙 서명 수정.
## 2026-06-11 | 실험실 1차 품질 | fix: lab.tsx FEATURE_ROUTES 2개 누락(daily-gratitude/our-playlist) + onSnapshot 에러 콜백 8개 기능 + date-decision/couple-bingo 단위 테스트 15종 추가 + mock getDocs empty 수정.
## 2026-06-11 | E2E 테스트 + Firestore 배포 | fix: onSnapshot 에러 핸들러, sidebar Lucide 아이콘, rules+indexes 배포. Maestro 3종(sidebar_icons/daily_gratitude/our_playlist) PASS.
## 2026-06-11 | 우리의 플레이리스트 | feat(our-playlist): addSong(BR-1/2/3/4)+deleteSong(BR-6)+subscribePlaylist(BR-5). OurPlaylistScreen(곡 목록·FAB·모달·롱프레스삭제). 테스트 19종 green.
## 2026-06-11 | 오늘의 고마움 | feat(daily-gratitude): setTodayGratitude(BR-1/2/3) + subscribePartnerGratitudeToday(BR-4) + getRecent7DaysGratitude(BR-5). GratitudeScreen. firestore.rules+indexes. 테스트 11종 green.
## 2026-06-11 | 정합성 수정 P0~P5 | fix: ESLint 0 warnings, 통합테스트 인프라, security-rules 3테스트, 누락 단위테스트 4종(BR-S2/BR-10/BR-3/BR-7), BR-3 스펙 준수(7d/3), 루트 PNG gitignore
## 2026-06-11 | 캘린더 뷰 개선 | feat(calendar): 운동/데이트/사진 탭 — TypeStatsBar(통계 바) + 월별 그룹핑(SectionList/ScrollView) + 사진 타입별 카드 디자인. general 구독 추가로 전체 기간 사진 표시(BR-10). husky+lint-staged 확인.
## 2026-06-11 | 화면 UX 개선 | fix(features): 5개 실험실 기능 화면 — DailyFood FlatList→ScrollView 교체, 파트너 닉네임 실명 표시(getDoc), 롱프레스 삭제 힌트 문구 추가.
## 2026-06-10 | 선물 위시리스트 | feat(gift-wishlist): addWishlistItem(BR-GW1/2/3)+toggleReceived(BR-GW4)+subscribeWishlist(BR-GW5)+deleteWishlistItem(BR-GW6). GiftWishlistScreen(상대/내 탭·받았어·롱프레스삭제·모달). 테스트 9종 green.
## 2026-06-10 | 처음 한 것들 | feat(first-moments): addFirstMoment(BR-FM1/2/3/5)+subscribeFirstMoments(BR-FM4/6). FirstMomentsScreen(추억 목록·모달·롱프레스삭제). 테스트 10종 green.
## 2026-06-10 | 오늘 뭐 먹었어 | feat(daily-food): logFood(BR-DF1/2/5)+subscribeTodayFood(BR-DF3/4)+deleteFood. DailyFoodScreen(식사타입 4종·상대/나 섹션·롱프레스삭제·모달). 테스트 8종 green.
## 2026-06-10 | 칭찬 저금통 | feat(compliment-jar): addCompliment(BR-CJ1/2/3) + subscribeCompliments(BR-CJ4/5 orderBy DESC). ComplimentJarScreen(받은/쓴 탭·모달·FAB). mock addDoc+orderBy 추가. 테스트 8종 green.
## 2026-06-10 | 자기 전 한 마디 | feat(night-message): sendNightMessage(upsert BR-NM1/2/5) + subscribeTodayMessages(실시간 BR-NM3/4). NightMessageScreen(탭 2종·수정·상대방카드). firestore.rules nightMessages 블록. 테스트 9종 green.
## 2026-06-10 | 캘린더 추가 뷰 | feat(calendar): 운동(🏃)/데이트(💑) 뷰 추가. subscribeEventsByType(coupleId+type+date복합인덱스) + useCalendarEventsByType 훅. ViewTab 4종(달력|운동|데이트|사진). TypeEventCard UI.
## 2026-06-10 | 실험실 탭 | feat(lab): core/features(getRegistry/setFeatureEnabled/subscribeFeatureSettings) + app/(tabs)/lab.tsx + 탭바 FlaskConical 추가 + 사이드바 활성 기능만 표시. 테스트 8종 green (BR-L1/L2/L3). registry mood-share→active, couple-bingo/date-decision experimental 등록.
## 2026-06-10 | 계획 갱신 | chore(plan): 비용 발생 항목(TestFlight·Storage·Apple Developer) 보류(ADR-019). 시뮬레이터 전용 계획 수립 — 실험실 탭→UI 완성도→캘린더 추가 뷰. HARNESS·decisions 갱신.
## 2026-06-10 | 컨디션 실시간 | fix(home): 내 컨디션 getTodayMood(일회성)→subscribeMyMoodToday(onSnapshot) 전환. 컨디션 탭 입력 후 홈 탭 돌아오면 즉시 반영.
## 2026-06-10 | UI 버그 | fix(ui): event 3화면 SafeAreaView — 상태바 겹침·뒤로가기 수정. fix(router): _layout (features) 등록 — 사이드바 빙고/투표 진입 수정. fix(firestore): photoIds undefined→[] 정규화 — 이벤트 상세 크래시 수정.
## 2026-06-10 | auth 레이스 수정 | fix(auth): signup/login setUser+setCoupleId 명시적 동기화 후 navigate. fix(auth): couple-connect user!.uid null-assertion 제거. docs: current.md 7단계 수정, HARNESS 아이콘 갱신, stage-7 링크 수정, auth-couple.md createInvite 반환 타입+Google 2차 표시.
## 2026-06-10 | E2E 두계정 | fix(rules): moodChecks 등 미존재 문서 read permission-denied 수정(canReadCoupleDoc). fix(auth): signup/login 명시적 navigate. feat(e2e): Maestro 5종 플로우. testID 추가(screen-*/btn-*). 컨디션/캘린더/채팅 동기화 1초 이내 확인.
## 2026-06-10 | UI 완성도 | feat(chat): 읽음 배지(최대9, 포커스시 초기화). feat(home): NextEventCard→이벤트상세 네비. feat(settings): 상대방 닉네임 표시. fix(calendar): updateEvent undefined→deleteField. fix(calendar): createEvent undefined placeName/memo 수정.
## 2026-06-10 | 홈+캘린더 | fix(calendar): addDoc undefined 필드 오류(placeName/memo) 수정. feat(home): NextEventCard(D-Day 배지/타입 이모지/장소명). feat(assets): 앱 아이콘·스플래시 — 두 하트 커플 모티프.
## 2026-06-10 | 빙고+둘다좋아 | feat(couple-bingo): 5x5 빙고판(설정/게임/빙고감지/완성). feat(date-decision): 후보관리+투표+자동공개. 사이드바에서 두 기능 모두 진입 가능.
## 2026-06-10 | 채팅+사이드바 | feat(chat): 실시간 채팅(서브컬렉션, 말풍선 UI) + 우측 사이드바(햄버거 메뉴) 추가. 탭 5개(홈|채팅|캘린더|컨디션|설정). 보조기능은 사이드바에서 진입.
## 2026-06-10 | 버그 수정 | fix(couple): createInvite Firestore LIST 쿼리→activeInviteCode GET 방식. fix(tabs): 로그아웃 후 로그인 리다이렉트. testID 추가(E2E 검증). Maestro 코드 생성 PASS / 로그아웃 리다이렉트 PASS.
## 2026-06-09 | 7단계 진행 | chore(eas): EAS 프로젝트 초기화(projectId 연결). Expo Go 실기기 QR 스캔 확인. TestFlight는 Apple Developer Program 가입 후 진행.
## 2026-06-09 | 5단계 완료 | feat(stage-5): 설정 탭(닉네임/기념일/로그아웃/커플 해제) + core/couple/disconnect(BR-D1/D4) + _layout BR-D2 구독. 테스트 3종 green. tsc 0 errors.
## 2026-06-09 | 4단계 완료 | feat(stage-4): 홈 화면(D+N일/컨디션/일정) + core/notifications(권한/Push Token/로컬 알림). 테스트 13종 green. 시뮬레이터 E2E 확인.
## 2026-06-09 | 3b단계 완료 | feat(stage-3b): mood-share 구현 완료. fix(auth): firebase/auth → @firebase/auth RN 빌드로 AsyncStorage persistence 수정. 시뮬레이터 E2E 확인.
## 2026-06-09 | 3b단계 | feat(stage-3b): mood-share 구현 — schema/API/MoodScreen/탭/registry. 50/50 green.
## 2026-06-09 | 2단계 완료(Storage 대기) | feat(stage-2): deleteEvent BR-8 테스트 + 사진 전체화면 뷰어 + useEventPhotos 훅 + 이벤트 수정 화면. 33/33 green. Storage 배포는 Blaze 업그레이드 후.
## 2026-06-09 | 2단계(진행) | feat(stage-2): core/calendar + core/storage + 캘린더 화면 + 이벤트 CRUD 화면 구현. 단위 테스트 30/30 green.
## 2026-06-09 | 1단계 완료 | chore(stage-1): E2E 검증 완료 — Firebase Auth REST + Firestore Rules 실 프로젝트 통과. current.md 2단계 전환.
## 2026-06-09 | 1단계 | feat(stage-1): core/auth, core/couple, auth store, 로그인/회원가입/커플연결 화면, 단위 테스트 13종 green
## 2026-05-15 | 0단계 | 프로젝트 시작. 하네스 파일 초기화.
## 2026-05-21 | 계획 | docs: 전체 단계 로드맵 수립 (0~7단계), 캘린더 스키마 확장, 3단계 3a/3b/3c 분리, 4단계 푸시 알림 구조 명세, 6단계 30일 유예 로직 설계, ADR-006 추가
## 2026-05-21 | 1단계 | feat(security): firestore.rules / storage.rules / firebase.json 추가, invitations 컬렉션 분리(ADR-007/008), stage-1 완료 기준에 규칙 배포 포함
## 2026-05-21 | 하네스 | chore(harness): SSOT 정리(current.md=진행 SSOT, stage-N.md=계획서). stage-0.md 신규. CLAUDE.md 재작성(패키지 정책 명확화, 셸 스크립트는 사람용 보조). stage-1~7의 중복 SSOT 필드 제거.
## 2026-05-21 | 하네스 | chore(harness): ADR-009 타임존(Asia/Seoul) 고정, Zustand store 위치 규칙, 사진/이벤트 삭제 시 Storage 정리 규칙, 테스트 정책(core 모듈만 강제), 세션 종료 diff 확인 항목 추가. stage-0~2 에 해당 항목 반영.
## 2026-05-21 | 하네스 | chore(harness): 버전 관리(커밋) 규칙 추가 — 작업 단위 종료 시 무조건 커밋, 메시지 형식 정의, push/force/하드리셋 자동 실행 금지
## 2026-05-21 | 하네스 | docs(specs): 기능별 스펙 7종 추가 — auth-couple, calendar, vote, mood, bingo, home, lab-settings. 비즈니스 룰/edge case/API 시그니처/Firestore 쓰기 패턴/연계 명시. CLAUDE.md/HARNESS.md 참조 추가.
## 2026-05-26 | 하네스 | docs(frontend): design-system.md / frontend.md / dev-environment.md 3종 추가, ADR-010~014, 설정 파일 시드(.eslintrc/.prettierrc/.env.example/eas.json), stage-0/7 보강, CLAUDE.md 코딩 규칙 강화
## 2026-05-26 | 하네스 | refactor(harness): AI 자동화 친화로 압축 — CLAUDE.md 106→90줄, HARNESS.md 75→48줄. FEATURE_SPEC_TEMPLATE.md/TEST_STRATEGY.md/FRONTEND_RULES.md 룰북 3종 신규. 기존 frontend/testing/design-system/dev-environment 는 참고용으로 격하. 커밋 전 expo start 검증 삭제. 사용자 확인 절차를 core/couple/.env/rules/push 등 7개로 축소.
## 2026-06-01 | 하네스 | refactor(docs): 룰북↔디테일 중복 제거(2층 엄격 분리). 룰북=체크 가능한 한 줄 규칙+링크, 디테일=코드/표/사유. FRONTEND_RULES 116→54줄, TEST_STRATEGY 115→50줄. 강제 매트릭스를 TEST_STRATEGY 단일 소스로(testing.md 중복 행 제거). CLAUDE.md 코딩 룰에서 프론트/테스트 중복 걷어내고 룰북 포인터로 교체. git 저장소 초기화 + .gitignore 추가.
## 2026-06-01 | 하네스 | docs(architecture): Feature 명명/레지스트리 매핑 표 추가 — featureId=폴더명=kebab-case 단일 규칙 고정(date-decision/mood-share/couple-bingo). 즉흥 작명 방지. CLAUDE.md 코딩 룰에 명명 규칙 한 줄 추가.
## 2026-06-01 | 하네스 | chore(docs): 기획 원본 .docx 2종을 docs/_archive/ 로 이동(루트 정리, gitignore 유지). docs(security): ADR-016 수용된 보안 트레이드오프 명시(invite 브루트포스/moodChecks docId/users 생성 순서) — firestore.rules 주석만, 동작 불변.
## 2026-06-01 | 하네스 | test(strategy): 단계적 엄격도 추가 — experimental feature 는 단위 테스트만 강제, active 승격 시 매트릭스 full + BR 매핑 완성. core/* 는 완화 없음. CLAUDE.md 코딩 룰에 연계 한 줄.
## 2026-06-01 | 하네스 | docs(specs): 와이어프레임 체계 도입 — FEATURE_SPEC_TEMPLATE 에 "와이어프레임" 섹션 추가, 스펙 7종(auth-couple/calendar/vote/mood/bingo/home/lab-settings)에 화면별 ASCII 와이어프레임 백필. 레이아웃=와이어프레임 진실 소스 규칙을 FRONTEND_RULES 에 명시.
## 2026-06-01 | 8단계 | docs: App Store 공개 출시 준비 — stage-8.md 신설(Apple 심사 체크리스트), ADR-017(계정 삭제/Sign in with Apple/개인정보 처리방침/invite 길이), ADR-005 공개 배포로 갱신, HARNESS 로드맵에 8단계 추가. auth-couple/lab-settings 에 forward-reference.
## 2026-06-05 | 계획 | docs(decisions): ADR-018 — 1차 MVP 범위 축소(인증(이메일)/캘린더 2뷰/컨디션/홈+기념일 디데이/단순 해제/TestFlight 게이트) + 2차 분리(투표·빙고·원격푸시·실험실·30일유예·공개출시). HARNESS 로드맵에 1차/2차 범위 컬럼 반영. current.md/stage-1 갱신.
## 2026-06-05 | 버그수정 | fix(specs): auth-couple BR-3 트랜잭션 내 쿼리 제거 — `tx.get(query())` 미지원 → `getDocs`+`writeBatch`. BR-0 + `ensureCouple` 추가(발급 전 커플 선생성). home BR-8 클라이언트 직접 푸시 → Cloud Function onWrite 발송(2차). architecture: fcmToken→expoPushToken 통일, couples.anniversaryDate 추가, 사진 EXIF 제거 명시.
## 2026-06-05 | 계획 | chore(firestore): 복합 인덱스 7종 정의(firestore.indexes.json) — 1차(calendarEvents coupleId+date ASC/DESC, moodChecks coupleId+userId+date) + 2차(type별 뷰/voteSessions/bingoBoards/dateCandidates). architecture.md 인덱스↔쿼리 매핑 표 추가, stage-1 배포에 firestore:indexes 포함.
## 2026-06-08 | 하네스 | chore(harness): 폴더명 plan→twowo, 문서 아카이브 분리(docs/_archive/), 린트 보안 규칙 3종, GitHub 연결(main 브랜치), .env Firebase 설정 완료
## 2026-06-08 | 0단계 | feat(init): Expo SDK 56 프로젝트 초기화 — 폴더 구조/feature-registry/design-system/tokens/컴포넌트 7종/firestore-hooks/Firebase 초기화/date 유틸 + 단위 테스트 5종 green
## 2026-06-11 | 테스트 | test(e2e): 실험실 기능 Maestro E2E 9종 전부 통과 — 사이드바 레이블 수정, hideKeyboard 제거, transparent Modal 스크린샷 우회, runFlow 조건부 분기(멱등성)
## 2026-06-11 | 테스트 | test(bingo/vote): BR↔테스트 매핑 완성 — checkLines/schema/subscribeCandidates/removeCandidate 신규 + toggleCell/castVote 보완, 40개 green. BR-8 50자 검증 API 추가
