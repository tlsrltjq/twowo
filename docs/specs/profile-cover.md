# 스펙: 프로필, 사귄 날, 커버 사진

> 2026-12-28에 화면별로 확정하고 만들었다. 시작 흐름에 이은 것은 2026-12-29다. 공통 원칙과 크기는 [화면 개편](./redesign.md)에 있다.
> 시작 흐름의 2·4·5걸음([auth-couple.md](./auth-couple.md))이고, 설정에서도 같은 폼(`components/profile/`)으로 고친다.

## 화면

- **프로필**: "어떻게 불러 줄까요?", 프로필 사진(96), 이름(20자). 사진은 앨범이나 카메라에서 고르고 원형으로 자른다. 사진이 없으면 이름 첫 글자를 색 원 안에 넣는다. 이름은 상대 화면에서 나를 부르는 모든 자리에 들어간다.
- **사귄 날**: 달력에서 고르고, 고르면 "348일째"가 바로 나온다. 달력에 표시된 날이 고른 날이다. 처음 열면 정해 둔 날이나 오늘이 골라져 있다.
- **커버 사진**: 오늘 탭 맨 위에 걸 사진 한 장.

사귄 날과 커버는 한 사람이 바꾸면 상대 화면에도 바뀐다.

| 상태 | 모습 |
| --- | --- |
| 시작 흐름에서 상대가 먼저 정함 | "지우가 1월 15일로 정했어요"와 "맞아요" · "고칠게요". 커버도 같다 |
| 미래 날짜 | 달력에서 고를 수 없다 |
| 사귄 날을 건너뜀 | 연결한 날부터 세고, 오늘 탭에 "사귄 날 정하기" 한 줄 |
| 커버를 건너뜀 | 오늘 탭 위쪽에 사진 대신 두 프로필과 일수. "커버 사진 걸기"가 오늘 할 것 맨 아래에 한 줄 |
| 커버 올리는 중 | 고른 사진을 흐리게 먼저 보여 준다 |

## 비즈니스 규칙

- **BR-PF1**: 이름은 앞뒤 빈칸을 떼고 1~20자. 이름의 기준은 `users/{uid}.displayName`이고 로그인이 덮어쓰지 않는다.
- **BR-PF2**: 프로필 사진은 긴 변 400으로 줄여 `users/{uid}.photo`에 data URL로 둔다(13만 자까지). 커플이 되기 전에도 고를 수 있어야 해서 `photoData`를 쓰지 않는다. 본인만 고치고 지금 연결된 상대만 읽는다.
- **BR-PF3**: 두 사람의 이름과 사진, 커플 문서는 `core/members`가 앱 전체에서 한 번만 구독한다. 상대가 바꾸면 바로 바뀐다. 이름이 없으면 "상대방"으로 부른다.
- **BR-AN1**: 사귄 날은 `couples/{coupleId}.anniversaryDate`. 둘 중 누구나 정하고 고치며 오늘(KST)까지만 고를 수 있다. 정하지 않았으면 연결한 날부터 센다. 연결한 날은 `couples.createdAt`, 곧 두 사람을 이은 연결에서 첫 코드를 만든 날이다. 들어오는 사람은 커플 문서에 자기만 더할 수 있어(BR-5) 이어진 때를 따로 적지 않는다. 코드를 며칠 만에 넣었으면 그만큼 앞선 날이다. 날짜는 달력에서 고르고 며칠째인지 바로 보인다. 달력에 표시된 날이 곧 고른 날이다. iOS 달력은 이미 표시된 날을 다시 누른 것을 알려 주지 않아, 따로 누르게 하면 오늘부터 만난 두 사람은 넘어갈 수 없다. 끊긴 연결의 사귄 날은 바꿀 수 없다.
- **BR-CV1**: 커버 사진은 `couples/{coupleId}.coverPhoto = {ref, thumb, by, at}`. 둘 중 누구나 바꾸고 상대 화면도 바뀐다. 이 커플의 `photoData`만 걸 수 있고, 해제된 연결에서는 바꿀 수 없다.
- **BR-CV2**: 커버를 바꾸거나 빼면 예전 원본을 같은 트랜잭션에서 지운다. 일정 사진을 커버로 걸 때도 따로 복사하므로 그 사진을 지워도 커버는 남는다.
- **BR-CV3**: 커버의 작은 사진, 사귄 날, 두 사람의 이름은 이 기기에 남겨 켜자마자 그린다. 그것을 읽기까지의 한순간에는 커버의 자리만 두고, 모르는 이름을 지어내지 않는다. 인터넷 없이 켜서 서버를 확인하지 못했으면 남은 값을 비우지 않는다. 한 번 본 큰 커버도 남으므로([photo-viewer.md](./photo-viewer.md) BR-PV6) 인터넷 없이 켜도 또렷하다.

## BR ↔ 테스트 매핑

| BR | 종류 | 위치 | 테스트 |
|----|------|------|--------|
| BR-PF1 | 단위 | core/couple/profile.test.ts, core/couple/ensureUserDoc.test.ts | 이름 자르기·길이, 로그인이 이름을 덮어쓰지 않음 |
| BR-PF2 | 단위·통합 | core/couple/profile.test.ts, \_\_tests\_\_/integration/profile-cover-rules.test.ts | 사진 저장·빼기, 상대만 읽기, 남의 프로필·큰 사진 거부 |
| BR-PF3 | 화면 | core/members/\_\_tests\_\_/members.test.tsx, \_\_tests\_\_/app/profile-cover.test.tsx | 이름·사진·사귄 날, 바로 바뀜, 이름 없는 상대 |
| BR-AN1 | 단위·화면·통합 | core/couple/since.test.ts, \_\_tests\_\_/app/tabs-and-settings.test.tsx, \_\_tests\_\_/app/start-flow.test.tsx, \_\_tests\_\_/integration/profile-cover-rules.test.ts | 오늘까지만, 바로 셈, '[regression] [BR-AN1] 달력에 표시된 오늘이 곧 고른 날…', 둘 다 고침, 남과 끊긴 연결 거부 |
| BR-CV1 | 화면·통합 | \_\_tests\_\_/app/profile-cover.test.tsx, \_\_tests\_\_/integration/profile-cover-rules.test.ts | 걸기·바꾸기, 실패 안내, 위조 거부 |
| BR-CV2 | 통합 | \_\_tests\_\_/integration/profile-cover-rules.test.ts | 바꿀 때와 뺄 때 원본 삭제 |
| BR-CV3 | 화면 | core/members/\_\_tests\_\_/members.test.tsx / today.test.tsx | 기기에 남은 값으로 먼저 그림, 인터넷 없이 켜도 비우지 않음 / 아직 모르면 자리만 |
