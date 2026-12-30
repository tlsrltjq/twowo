# 스펙: 설정, 연결 끊기, 계정 삭제

> 2026-12-28에 화면별로 확정하고 2026-12-29에 만들었다. 공통 원칙과 크기는 [화면 개편](./redesign.md)에 있다.
> 화면은 `app/settings/`와 `app/(auth)/disconnected.tsx`, 부품은 `components/settings/`, 이 휴대폰에만 두는 설정은 `core/stores/device.store.ts`에 있다.
> 짝 문서: `docs/architecture.md`(users, couples, featureSettings), `firestore.rules`, ADR-037·040·041, `docs/runbook.md` 10절.

## 하는 일

- 내 프로필, 사귄 날, 커버 사진, 쓰는 기능을 고치고 기록을 파일로 내보낸다.
- 포인트 색과 화면 모드, 알림을 이 휴대폰에 맞춘다. 상대와 나누지 않는다.
- 연결을 끊고 되돌린다.
- 계정과 내가 남긴 것을 지운다. 연결 끊기와 계정 삭제는 별개다.

## 화면

### 설정 (`app/settings/index.tsx`)

우리 탭의 톱니로 들어간다. 맨 위에 내 프로필(사진 56, 이름, 이메일)이 있고 누르면 프로필 고치기로 간다.

| 묶음 | 줄 |
| --- | --- |
| 우리 | 사귄 날(날짜, 없으면 "아직 안 정했어요"), 커버 사진(없으면 "아직 없어요"), 쓰는 기능, 기록 내보내기([record-export.md](./record-export.md)) |
| 화면 | 포인트 색(고른 색의 이름), 화면 모드(기기 설정·밝게·어둡게) |
| 알림 | 일정 알림과 전날 알림 시각, 오늘 할 것 알림과 시각 |
| 계정 | 비밀번호 바꾸기, 로그아웃, 앱 정보(버전, 문의, 약관, 개인정보, 오픈소스) |

연결 끊기와 계정 삭제는 맨 아래에 작은 글씨로 둔다. 빨간 묶음을 따로 만들지 않는다.

| 상태 | 모습 |
| --- | --- |
| 기기에서 알림이 꺼져 있음 | 알림 묶음 위에 "기기 설정에서 알림이 꺼져 있어요"와 설정 열기. 스위치는 꺼진 모습으로 막는다. 다시 켜면 골라 둔 대로 돌아온다 |
| 기록을 모으는 중 | 그 줄에 "기록을 모으고 있어요"와 진행 표시 |
| 인터넷 끊김 | 기록 내보내기를 흐리게 |
| 로그아웃 | 한 번 묻는다. "남긴 기록은 지워지지 않아요." |

### 쓰는 기능 (`app/settings/features.tsx`)

"지우에게도 함께 적용돼요" 아래에 기능마다 이름, 한 줄 설명, 스위치.

| 상태 | 모습 |
| --- | --- |
| 기능을 끔 | 오늘 탭과 우리 탭에서 빠지고, 설명 자리에 "꺼 두었어요. 남긴 기록은 지워지지 않아요" |
| 상대가 바꿈 | 바뀐 상태로 보인다. 따로 알리지 않는다 |
| 저장 실패 | 스위치를 되돌리고 "저장하지 못했어요" |
| 인터넷 끊김 | 스위치를 막는다. 두 사람에게 함께 적용되므로 나중에 몰래 바뀌지 않게 한다 |

### 연결 끊기 (`app/settings/disconnect.tsx`)

무엇이 달라지는지 네 줄로 먼저 보여 준다: 상대 앱에서도 바로 끊김, 둘 다 기록을 볼 수 없지만 지워지지는 않음, 새로 연결해도 기록은 옮겨지지 않음, 둘 다 새 연결을 시작하기 전까지는 내가 되돌릴 수 있음. 그 아래에 "끊기 전에 기록을 파일로 저장하기"와 상대 이름을 적는 칸.

| 상태 | 모습 |
| --- | --- |
| 이름을 덜 적음 | 버튼이 흐림 |
| 끊는 중 | 버튼에 진행 표시, 뒤로 가기 잠금 |
| 끊지 못함 | "끊지 못했어요. 다시 눌러 주세요". 연결은 그대로 |
| 인터넷 끊김 | 버튼이 흐림 |
| 기록을 파일로 모으는 중 | 버튼이 흐림 ([record-export](./record-export.md) BR-5) |

### 끊긴 뒤 (`app/(auth)/disconnected.tsx`)

두 사람 모두 탭 대신 이 화면을 본다. 앱을 다시 켜도 같다.

| 누가 | 모습 |
| --- | --- |
| 끊은 사람 | "연결을 끊었어요". 되돌리기, 새로 연결하기, 오른쪽 위 메뉴(로그아웃, 계정 삭제) |
| 끊은 사람, 되돌리기가 거절됨 | "이제 되돌릴 수 없어요. 지우가 새 연결을 시작했거나 계정을 지웠어요". 되돌리기를 거두고 새로 연결하기만 남긴다 |
| 상대 | "지우가 연결을 끊었어요". 새로 연결하기, 로그아웃, 계정 삭제. 되돌리기는 없다 |
| 되돌림 | 두 사람 모두 저절로 오늘 탭으로 |

상대가 계정을 지웠는지, 다른 사람과 이어졌는지는 앱이 알 수 없다. 끊긴 뒤에는 상대의 문서를 읽을 수 없기 때문이다. 그래서 두 가지를 갈라 말하지 않고, 되돌리기를 기다리는 화면에서도 기록이 남아 있다고 장담하지 않는다.

### 계정 삭제 (`app/settings/delete-account.tsx`)

지워지는 것과 남는 것을 나눠 보여 주고 비밀번호를 다시 받는다. 연결 화면과 끊긴 화면에서도 들어올 수 있다.

| 지워지는 것 | 남는 것 |
| --- | --- |
| 로그인 계정과 프로필, 내가 올린 사진, 내가 적은 글·일정·채팅, 지금 연결 | 상대가 올린 사진과 적은 글(연결이 끊겨 앱에서는 볼 수 없다), 함께 만든 투표 결과와 빙고판, 같은 계정으로 다시 들어오지 못하게 막는 표시 |

| 상태 | 모습 |
| --- | --- |
| 비밀번호가 틀림 | "비밀번호가 맞지 않아요". 아무것도 지우지 않는다 |
| 기록을 파일로 모으는 중 | 버튼이 흐림 ([record-export](./record-export.md) BR-5) |
| 지우는 중 | 버튼에 진행 표시, 나가지 못하게 잠금. 느려도 끝까지 기다린다 |
| 끝까지 지우지 못함 | "계정을 마저 지워 주세요" 화면. 비밀번호를 적으면 남은 것부터 지운다. 로그아웃하고 나중에 할 수 있고, 다시 로그인해도 이 화면으로 온다. 로그아웃을 묻는 창도 그렇게 말한다 |
| 다 지움 | "계정을 지웠어요"와 첫 화면 |

## 비즈니스 룰

### 설정

- **BR-ST1**: 설정은 우리·화면·알림·계정 네 묶음이고 줄마다 지금 값을 보여 준다.
- **BR-ST2**: 포인트 색과 화면 모드는 이 휴대폰에만 둔다. 화면 모드는 기기 설정 따라가기·밝게·어둡게이고, 날짜 선택기와 확인 창 같은 시스템 화면도 같은 밝기로 바뀐다. 새로 까는 사람은 기기 설정을 따라가고, 쓰던 사람은 쓰던 밝기를 지킨다. 저장해 둔 값을 읽기 전에는 첫 화면을 그리지 않는다.
- **BR-ST3**: 일정 알림은 휴대폰마다 켜고 끈다(처음에는 켜짐). 전날 알림의 시각도 휴대폰마다 고른다(처음에는 저녁 9시). 어느 일정을 알릴지는 일정에서 고르고 두 사람이 함께 쓴다([calendar.md](./calendar.md) BR-14).
- **BR-ST4**: 오늘 할 것 알림은 처음에 꺼져 있다. 켜면 고른 시각(처음에는 저녁 8시)에 하루 한 번 알린다. 오늘 할 것을 다 했으면 그날 것은 걸지 않는다. 앞으로 14일 치를 미리 걸어 두므로 그 뒤로 앱을 열지 않으면 멈춘다. 누르면 오늘 탭으로 간다.
- **BR-ST5**: 알림 권한은 알림을 처음 켤 때 묻는다. 허락하지 않으면 켜지지 않고, 기기 설정으로 가는 줄을 둔다. 창을 띄우거나 스스로 다시 묻지 않는다.
- **BR-PW1**: 비밀번호를 바꾸려면 지금 비밀번호가 맞아야 한다. 새 비밀번호는 6자 이상. 두 칸을 다 적기 전에는 저장할 수 없다. 지금 비밀번호를 잊었으면 재설정 메일을 보낸다(BR-PW2, [auth-couple.md](./auth-couple.md)). 바뀌었는데 답만 끊긴 뒤 다시 누르면 틀렸다고 하지 않고 바꾼 것으로 친다. 바꾸는 사이 밀어서 나가면 끝났을 때 결과만 알리고, 그 앞의 화면은 닫지 않는다(프로필과 사귄 날도 같다).
- **BR-S1**: 이름은 `users/{uid}.displayName`. 본인만 고친다. 자세한 규칙은 [profile-cover.md](./profile-cover.md) BR-PF1.
- **BR-S2**: 로그아웃하면 이 앱이 들고 있던 계정·커플 상태와 사진, 아직 끝나지 않은 읽기 결과를 모두 버린다. 이 휴대폰에 남긴 사진 파일과 사진을 올리며 생긴 사본도 지운다(ADR-049). 연결이 끊기거나 다른 커플이 되거나 계정을 지울 때도 같다. 앱을 켤 때는 누구인지 확인한 뒤에만 지운다. 앞 계정의 요청이 늦게 끝나도 새 계정의 상태와 화면을 바꾸지 않는다.

### 쓰는 기능

- **BR-L1**: 목록은 `feature-registry/registry.ts`의 `status: 'experimental'`만 보여 준다. `active`는 늘 켜져 있고 `hidden`은 보이지 않는다.
- **BR-L2**: 켜고 끈 상태는 `featureSettings/{coupleId}_{featureId}` 문서로 저장한다. 문서가 없으면 켜진 것으로 본다(ADR-037). 한 번 끈 것은 꺼진 채로 남는다.
- **BR-L3**: 바꾸면 두 사람에게 실시간으로 적용된다. 둘이 함께 바꾸면 마지막 것이 남는다.
- **BR-L4**: 끄거나 `hidden`으로 바꿔도 기록은 지우지 않는다. 켜고 끄기는 `featureSettings` 문서만 고친다.

### 연결 끊기

- **BR-D1**: 끊기는 `couples/{id}`에 `status: 'disconnected'`, `disconnectedAt`, `disconnectedBy`만 적는다. 문서와 기록은 지우지 않는다. 상대 이름을 다 적어야 누를 수 있다. 인터넷이 없으면 실패한다. 나중에 연결됐을 때 몰래 끊기지 않게 한다. 둘이 함께 끊으면 먼저 닿은 사람이 끊은 사람이고, 두 휴대폰이 같은 사람을 끊은 사람으로 안다. 되돌리기는 그 사람만 할 수 있다.
- **BR-D2**: 끊으면 두 사람 모두 바로 끊긴 화면으로 간다. 누가 끊었는지에 따라 문구와 버튼이 다르다.
- **BR-D3**: 끊긴 연결의 기록은 두 사람 모두 읽고 쓸 수 없다. 스스로 지워지지 않는다. 커버와 사귄 날이 든 연결 문서는 아직 새로 연결하지 않은 사람만 읽는다(되돌리려면 읽어야 한다).
- **BR-D4**: 끊은 사람만 되돌릴 수 있고, **두 사람 모두 아직 새 연결을 시작하지 않았을 때만** 된다(ADR-040). 되돌리면 기록이 다시 보이고, 상대가 원하지 않으면 다시 끊을 수 있다. 한 사람이라도 새 코드를 만들었거나 다른 사람과 이어졌거나 계정을 지웠으면 서버가 거절한다. 틀린 코드를 넣은 것은 새 연결을 시작한 것으로 치지 않는다. 맞는 코드를 넣어 지난 연결을 놓은 뒤에 합류가 실패했으면 되돌리기를 더 내밀지 않는다. 새 연결로 기록이 옮겨 가지는 않는다.

만들지 않은 것: 끊은 지 30일 뒤의 자동 정리(BR-D5), 3일 전 알림(BR-D6), 바로 완전히 지우기(BR-D7). 서버 코드가 필요한데 지금은 돌릴 수 없다(ADR-032). `functions/src/cleanup.ts`는 배포하지 않은 옛 소스이고, 다시 쓰려면 정책부터 정해야 한다.

### 계정 삭제

- **BR-A1**: 비밀번호로 본인을 다시 확인하고 인증 토큰을 새로 받은 뒤에 시작한다. 그 전에는 아무것도 바꾸지 않는다. 서버도 최근 5분 안에 확인한 사람인지 본다. 확인하는 사이 상대가 끊었으면, 비밀번호가 틀린 뒤에도 끊긴 화면으로 간다.
- **BR-A2**: 순서는 연결과 프로필 → 내가 남긴 것 → 로그인 계정이다(ADR-041).
  1. 연결 끊기, 프로필을 탈퇴 표식으로 바꾸기, 알림 토큰과 초대 지우기를 한 트랜잭션으로 한다. 연결이 없거나 이미 끊겼어도 된다.
  2. 지금 연결과 지난 연결에서 **내가 적거나 올린 것**을 지운다: 일정, 어디 갈까 후보, 상태 한 줄, 한 마디, 고마움, 보낸 칭찬, 노래, 예전 개인 빙고판, 일정 사진, 밥, 처음 한 것들, 위시, 채팅, 내가 건 커버, 사진 원본, 읽은 시각, 찜. 상대가 적은 처음 한 것들에 내가 붙인 사진은 자리만 비우고 글은 둔다.
  3. 로그인 계정을 지우고 이 휴대폰에 남은 두 사람의 이름·프로필 사진·마지막 연결, 받아 둔 사진 파일과 올리며 생긴 사본도 지운다.
- **BR-A3**: 연결을 한순간 놓친 것은 묻지 않고 이어서 지운다. 1이 끝난 뒤에 멈추면 "마저 지우기"로 알리고, 다시 하면 남은 것부터 이어서 지운다. 다시 로그인하거나 앱을 다시 켜도 그 화면으로 온다. 1이 끝났는데 답만 끊겼으면 다시 확인해 그 화면으로 보낸다. 끊겨 있어 확인하지 못하면 인터넷이 돌아왔을 때 확인한다. 이미 지운 것은 다시 만들어지지 않는다.
- **BR-A4**: 탈퇴 표식은 `{id, coupleId: null, deletionRequestedAt}`뿐이다. 이메일·이름·토큰은 남기지 않는다. 표식이 찍히면 기존 토큰으로는 내 것을 찾아 지우는 일만 할 수 있고, 기록을 읽거나 프로필을 되살리거나 다시 연결할 수 없다.
- **BR-A5**: 화면, 이용약관, 개인정보 안내가 같은 범위를 말한다. 지워지는 것과 남는 것을 나눠 적는다.

예전 Storage에 올라간 사진 파일은 앱에서 지울 수 없다. 결제 계정이 닫혀 저장소가 거절하기 때문이다(ADR-032). 그 사진의 목록과 썸네일은 지운다.

## 함수

| 함수 | 하는 일 |
| --- | --- |
| `leaveCouple()`, `returnToCouple()`, `removeAccount(password)` (`core/auth/session.ts`) | 화면이 부르는 것. 끝나면 상태를 바꾸고, 화면은 상태를 따라간다([redesign.md](./redesign.md) BR-TB3) |
| `disconnectCouple(uid, coupleId)`, `restoreCouple(uid, coupleId)` (`core/couple/disconnect.ts`) | 끊기와 되돌리기 트랜잭션 |
| `prepareAccountDeletion(uid)`, `eraseMine(uid)`, `deleteAccount(password)` (`core/auth/`) | 계정 삭제의 세 단계 |
| `setFeatureEnabled(coupleId, featureId, enabled)`, `useFeatures()` (`core/features/`) | 쓰는 기능 |
| `syncReminders(prefix, plans)` (`core/notifications/`) | 이 휴대폰의 예약을 계획과 같게 맞춘다 |

## BR ↔ 테스트 매핑

`__tests__/app/`의 파일은 이름만 적는다.

| BR | 종류 | 위치 | 테스트 |
|----|------|------|--------|
| BR-ST1 | 화면 | settings.test.tsx | 묶음마다 지금 값, 정하지 않은 사귄 날과 커버, 묶음 밖의 작은 글씨 |
| BR-ST2 | 화면 | settings.test.tsx, regression-dark-system-ui.test.tsx, routes.test.tsx | 색의 이름과 세 모드, 시스템 화면의 밝기, 읽기 전에는 그리지 않음 |
| BR-ST3 | 단위·화면 | core/notifications/\_\_tests\_\_/events.test.ts, settings.test.tsx, reminders.test.tsx | 고른 시각에 울림, 켜져 있을 때만 시각을 고름, 끄면 예약을 지움 |
| BR-ST4 | 단위·화면 | core/notifications/\_\_tests\_\_/todos.test.ts, today.test.tsx, reminders.test.tsx, settings.test.tsx | 두 주 치, 다 했거나 시각이 지나면 내일부터, 누르면 오늘 탭 |
| BR-ST5 | 화면 | settings.test.tsx, reminders.test.tsx | 켤 때 처음 물음, 거절하면 켜지지 않음, 설정에서 켜고 돌아오면 예약 |
| BR-PW1 | 단위·화면 | core/auth/deleteAccount.test.ts, settings.test.tsx | 지금 비밀번호가 맞아야 함, 틀리면 적은 것을 지킴, 짧은 비밀번호, 인터넷 끊김, 답만 끊김, 바꾸는 사이 나감 |
| BR-S1 | 통합 | \_\_tests\_\_/integration/profile-cover-rules.test.ts | 상대의 프로필은 고칠 수 없음 |
| BR-S2 | 단위·화면 | core/auth/signOut.test.ts, core/auth/session.test.ts, core/photos/\_\_tests\_\_/sessionCache.test.ts, files.test.ts, keep.test.ts, plugins/withAndroidNoHttpCache.test.js, plugins/withIosNoHttpCache.test.js, settings.test.tsx | 늦게 끝난 앞 계정의 결과를 버림, 메모리와 휴대폰의 사진, 올리며 생긴 사본, 서버의 답을 파일로 적지 않음, 지우지 못하면 다시, 한 번 묻기 |
| BR-L1 | 단위 | core/features/\_\_tests\_\_/getRegistry.test.ts | experimental만 목록에 |
| BR-L2 | 단위·화면 | core/features/\_\_tests\_\_/setFeatureEnabled.test.ts, tabs-and-settings.test.tsx | 고른 적이 없으면 켜짐, 저장하지 못하면 되돌림 |
| BR-L3 | 단위 | core/features/\_\_tests\_\_/setFeatureEnabled.test.ts | 커플의 설정만 실시간으로 |
| BR-L4 | 화면 | tabs-and-settings.test.tsx | 끄면 기록이 남는다고 알림 |
| BR-D1 | 단위·화면 | core/couple/connection.test.ts, core/auth/session.test.ts, leaving.test.tsx | 끊은 사람과 때, 이름을 다 적어야 함, 실패와 인터넷 끊김, 둘이 함께 끊음 |
| BR-D2 | 단위·화면 | core/auth/session.test.ts, leaving.test.tsx | 상대가 끊거나 되돌리면 화면이 따라감, 사람마다 다른 버튼 |
| BR-D3 | 통합 | \_\_tests\_\_/integration/couple-privacy-flow.test.ts, two-account-lifecycle.test.ts, hostile-writes.test.ts | 끊긴 뒤 14가지 기록의 읽기·목록·고치기·지우기 거부, 새로 연결한 사람은 옛 연결 문서도 못 읽음 |
| BR-D4 | 단위·화면·통합 | core/couple/connection.test.ts, core/couple/invite.test.ts, core/auth/session.test.ts, leaving.test.tsx, couple-connect.test.tsx, \_\_tests\_\_/integration/couple-restore.test.ts | 되돌리면 기록이 보임, 조건을 벗어난 되돌리기 거절, 틀린 코드로는 기회를 잃지 않음, 지난 연결을 놓은 뒤의 실패, 되돌린 연결은 처음 이어진 것처럼 묻지 않음 |
| BR-A1 | 단위·화면·통합 | core/auth/deleteAccount.test.ts, core/auth/session.test.ts, leaving.test.tsx, \_\_tests\_\_/integration/account-deletion.test.ts, account-deletion-auth.test.ts | 틀리면 아무것도 바뀌지 않음, 최근 확인이 없는 요청 거절, 확인하는 사이 상대가 끊음 |
| BR-A2 | 통합 | \_\_tests\_\_/integration/account-deletion.test.ts, erase-mine.test.ts, account-deletion-auth.test.ts | 첫 단계의 범위, 내 것만 지움, 함께 쓰던 기록의 사진 자리, 많아도 끝까지, 지우는 동안에만 열리는 문 |
| BR-A3 | 단위·화면·통합 | core/auth/deleteAccount.test.ts, core/auth/session.test.ts, core/couple/ensureUserDoc.test.ts, leaving.test.tsx, account-deletion.test.ts | 멈춘 곳부터 이어서, 한순간 끊긴 것은 묻지 않음, 마저 지우는 화면과 로그아웃 창의 말, 답만 끊김, 인터넷이 돌아온 뒤의 확인, 이 휴대폰에 남은 것 |
| BR-A4 | 통합 | \_\_tests\_\_/integration/account-deletion.test.ts, erase-mine.test.ts, storage-rules.test.ts | 기존 토큰의 접근·되살리기·다시 연결 차단 |
| BR-A5 | 화면 | leaving.test.tsx | 지워지는 것과 남는 것, 약관·개인정보 안내의 같은 범위 |
