# 스펙: 시작 흐름과 커플 연결

> 2026-12-28에 화면별로 확정하고 2026-12-29에 만들었다. 공통 원칙과 크기는 [화면 개편](./redesign.md)에 있다.
> 화면은 `app/(auth)/`, 부품은 `components/start/`, 규칙은 `core/auth/`와 `core/couple/`에 있다.
> 짝 문서: `docs/architecture.md`(users, couples, invitations), `firestore.rules`, ADR-007·016·018·020·042. 프로필·사귄 날·커버의 저장 규칙은 [profile-cover.md](./profile-cover.md), 연결 끊기와 계정 삭제는 [lab-settings.md](./lab-settings.md).

## 하는 일

- 이메일로 가입하고 로그인한다. 구글 로그인은 넣지 않는다(ADR-018). 넣으면 Apple 로그인도 함께 넣어야 한다.
- 한 사람이 6자리 초대 코드를 만들어 보내고, 다른 사람이 그 코드를 넣으면 두 사람이 한 커플(`coupleId`)로 이어진다.
- 이어지기 전에는 네 탭에 들어갈 수 없다.

## 화면

### 시작 흐름

가입한 사람은 다섯 걸음을 지난다. 위쪽에 진행 막대가 있다.

| 걸음 | 받는 것 | 건너뛰기 | 파일 |
| --- | --- | --- | --- |
| 1. 가입 | 이메일, 비밀번호, 약관 동의 | 불가 | `signup.tsx` |
| 2. 프로필 | 이름, 프로필 사진 | 사진만 | `profile.tsx` |
| 3. 커플 연결 | 코드 만들기 또는 받은 코드 넣기 | 불가 | `couple-connect.tsx` |
| 4. 사귄 날 | 날짜 | 가능(연결한 날부터 셈) | `since.tsx` |
| 5. 커버 사진 | 사진 한 장 | 가능 | `cover.tsx` |

4·5걸음은 둘 중 한 사람만 하면 된다. 상대가 먼저 정했으면 "지우가 1월 15일로 정했어요"를 보여 주고 "맞아요"와 "고칠게요"만 받는다. 내가 고르거나 저장하는 사이에 상대가 정해도 고르던 화면은 바뀌지 않는다. 커버를 올리는 동안에는 뒤로 갈 수 없다.

알림 권한은 이 흐름에서 묻지 않는다. 알림을 처음 켤 때 묻는다([lab-settings.md](./lab-settings.md) BR-ST5).

### 첫 화면, 가입, 로그인

첫 화면은 "시작하기"와 "이미 계정이 있어요" 둘뿐이다.

- 가입: 이메일, 비밀번호(칸 아래 "6자 이상", 눈 모양을 눌러 보기), "모두 동의" 한 줄. 펼치면 이용약관과 개인정보 처리방침을 각각 읽는다. 문서는 가입 화면 위에 덮어서 연다.
- 로그인: 이메일, 비밀번호, "비밀번호를 잊었어요".
- 재설정: 이메일을 받아 링크를 보낸다. 적던 이메일은 세 화면이 이어 쓴다.

| 상태 | 모습 |
| --- | --- |
| 이메일 형식이 틀림 | 칸 아래 "이메일 주소를 다시 확인해 주세요" |
| 이미 가입한 이메일 | "이미 가입한 이메일이에요"와 로그인으로 가기 |
| 로그인 실패 | "이메일이나 비밀번호가 맞지 않아요". 어느 쪽인지는 알려 주지 않는다 |
| 시도가 너무 많음 | "잠시 뒤에 다시 해 주세요" |
| 들어간 뒤 계정을 확인하는 중 | 로그인 화면에 머물며 버튼에 진행 표시 |
| 재설정 메일 보냄 | "메일을 보냈어요. 메일함을 확인해 주세요". 가입한 이메일인지와 무관하게 같은 말 |
| 인터넷 끊김 | 버튼을 흐리게 두고 "인터넷 연결을 확인해 주세요" |

### 커플 연결

먼저 "코드 만들기"와 "받은 코드가 있어요" 가운데 하나를 고른다. 유효한 코드가 있으면 "내 코드 보기"가 된다. 오른쪽 위 메뉴에 지금 계정의 이메일과 로그아웃, 계정 삭제가 있다.

- 내 코드: 코드를 크게(34), 그 아래 남은 시간(1분마다 갱신), 복사와 보내기.
- 코드 넣기: 여섯 칸. 붙여 넣으면 한 번에 채워지고, 여섯 자가 차면 바로 확인한다. 확인하는 동안에도 자판을 닫지 않는다.

| 상태 | 모습 |
| --- | --- |
| 코드 만드는 중 | 코드 자리에 회색 막대 |
| 기다리는 중 | "상대가 코드를 넣으면 자동으로 넘어가요" |
| 1시간 미만 남음 | 남은 시간을 코랄로 |
| 만료됨 | 코드를 흐리게, "코드가 만료됐어요"와 새 코드 만들기 |
| 코드를 만들지 못함 | "코드를 만들지 못했어요"와 다시 만들기 |
| 만들어 둔 코드가 있는지 읽지 못함 | "불러오지 못했어요"와 다시 시도. 없는 것처럼 새로 만들게 하면 보내 둔 코드가 죽는다 |
| 잘못된 코드 | 칸을 비우고 "코드를 다시 확인해 주세요" |
| 만료된 코드 | "만료된 코드예요. 새 코드를 부탁해 주세요" |
| 내가 만든 코드 | "내가 만든 코드예요. 상대가 넣어야 해요" |
| 이미 쓴 코드 | "코드를 다시 확인해 주세요". 이어지고 나면 코드를 곧바로 지우기 때문이다. 확인하는 바로 그 순간에 다른 사람이 먼저 이어졌을 때만 "이미 다른 사람과 연결된 코드예요" |
| 인터넷 때문에 확인하지 못함 | 적은 코드를 그대로 두고 다시 확인하기 |
| 연결됨 | 두 프로필이 나란히 나오고 4걸음으로 |
| 끊긴 뒤 새로 연결할 때 | "새로 연결하기 시작하면 지난 연결은 되돌릴 수 없어요". 만들거나 넣기 전에는 뒤로 갈 수 있다 |

## 비즈니스 룰

### 들어갈 수 있는 곳

- **BR-SU1**: 시작 흐름은 다섯 걸음이고, 앱을 닫았다 열어도 마친 걸음부터 이어진다. 연결한 뒤의 두 걸음(사귄 날, 커버)을 어디까지 했는지는 이 휴대폰에만 적어 둔다. 앞 연결에서 하다 만 걸음은 새 연결에 이어지지 않는다. 건너뛴 뒤에 늦게 끝난 저장은 그다음 걸음을 넘기지 않는다. 이 흐름이 생기기 전에 이어진 두 사람과 다른 휴대폰에서 로그인한 사람은 묻지 않고 오늘 탭으로 간다.
- **BR-SU2**: 가입은 이메일·비밀번호(6자 이상)·약관 동의만 받는다. 이름은 다음 걸음에서 받는다. 실패한 까닭은 우리말로 알리되 이메일과 비밀번호 가운데 어느 쪽이 틀렸는지는 말하지 않는다. 동의했다는 기록은 따로 저장하지 않는다. 실패한 화면을 떠날 때는 비밀번호 칸을 비운다. 남겨 두면 iOS가 틀린 비밀번호를 저장할지 묻는다.
- **BR-PW2**: 재설정 메일은 한국어로 보내고, 가입하지 않은 이메일이어도 보낸 것처럼 끝낸다. 누가 가입했는지 알아내지 못하게 한다.
- **BR-10**: 두 사람이 이어진 활성 커플만 탭으로 간다. 초대만 만들고 혼자 기다리는 사람은 연결 화면에 머문다.
- **BR-12**: 서버에 묻지 못하면(인터넷 없음, 3초 넘게 응답 없음) 이 기기가 마지막으로 확인한 연결로 들어가고, 인터넷이 돌아오면 다시 확인해 바로잡는다. 기억한 연결이 없으면 연결 화면으로 보내지 않고 "인터넷에 연결되면 바로 열게요"로 기다린다. 서버가 거절한 계정에는 쓰지 않는다. 기억은 계정별로 기기에만 두며 연결이 끊기면 지운다.

상태마다 열리는 화면은 [redesign.md](./redesign.md) BR-TB3이 정한다.

### 초대와 연결

- **BR-SU3**: 연결 화면은 유효한 코드가 있으면 새로 만들지 않고 그 코드를 다시 보여 준다. 남은 시간을 함께 적고, 1시간이 안 남으면 강조하고, 지나면 새 코드를 만들게 한다. 코드는 여섯 자가 차면 바로 확인한다. 받은 메시지를 통째로 붙여 넣어도 코드만 남는다. 거절되면 칸을 비우고 까닭을 적는다. 만들거나 넣기에 실패했다고 나와도 답만 끊겼을 수 있으므로, 서버에 남은 연결과 코드를 다시 보고 그대로 이어 간다.
- **BR-0**: 코드를 만들기 전에 내 커플 문서(`memberIds: [나]`)와 `users.coupleId`가 먼저 있어야 한다. 초대를 만드는 규칙이 내 커플인지 보기 때문이다(ADR-016-3). 새 코드를 만들면 새 커플이 끊긴 연결을 대신한다.
- **BR-1**: 로그인한 사람의 `users/{uid}`는 늘 있다. 없으면 만든다(`coupleId: null`).
- **BR-2**: 코드는 대문자와 숫자 6자리. 헷갈리는 `0 O I 1`은 쓰지 않는다.
- **BR-3**: 다시 만들면 앞의 코드는 지운다. 앞 코드 지우기, 새 코드 만들기, `users.activeInviteCode` 바꾸기를 한 트랜잭션으로 하고, 서버는 지금 코드로만 합류하게 한다.
- **BR-4**: 코드는 24시간 동안 쓸 수 있다.
- **BR-5**: 합류는 멤버 추가, 가입자의 `coupleId`, 초대의 `usedBy`를 한꺼번에 쓴다. 서버가 지금 초대인지, 발급자와 커플이 맞는지, 쓰지 않았는지, 만료되지 않았는지, 가입자가 이어져 있지 않은지 확인한다. 커플 ID만 아는 요청은 거절한다. 쓴 초대는 그다음에 지우고, 지우지 못해도 연결은 성공이다.
- **BR-6**: 내가 만든 코드는 내가 넣을 수 없다. 내 코드는 그대로 둔다.
- **BR-7**: 이미 두 사람이 이어진 사람은 다른 코드를 넣을 수 없다. 이어진 채로 참조만 지우거나 새 연결을 만들어 옮겨 가는 요청도 서버가 거절한다.
- **BR-8**: 커플은 두 사람까지.
- **BR-9**: `users.accessDisabled`는 관리자만 바꾼다. 값이 true면 로그인한 상태여도 읽기·쓰기·초대를 모두 거절한다.
- **BR-11**: 둘 다 코드를 만들었어도 한 사람이 상대의 코드를 넣으면 된다. 내 초대는 저절로 거둔다. 그사이에 상대가 내 코드로 먼저 들어왔으면 그 연결을 지킨다. 두 사람이 같은 순간에 서로의 코드를 넣으면 저마다 제 초대를 먼저 거둬 둘 다 실패할 수 있다. 그때는 거둔 코드를 보여 주지 않고 다시 만들게 한다. 코드를 먼저 확인한 뒤에 앞의 연결을 놓으므로, 틀린 코드를 넣었다고 되돌릴 기회를 잃지 않는다(BR-D4).

## Edge case

| 상황 | 동작 |
|------|------|
| 확인하는 중에 인터넷이 끊김 | 일부만 적용되지 않는다. 적은 코드를 두고 다시 확인하게 한다. 이어진 뒤에 답만 끊겼으면 다음 걸음으로 간다 |
| 초대만 만들고 앱을 닫은 사이 상대가 들어옴 | 다시 열면 4걸음부터 |
| 인터넷 없이 앱을 켬 | BR-12. 위쪽 띠로 끊김을 알린다 |
| 다른 휴대폰에서 같은 계정으로 로그인 | 저마다 연결을 확인한다. 4·5걸음은 묻지 않는다 |
| 지우다 만 계정으로 로그인 | 계정을 마저 지우는 화면([lab-settings.md](./lab-settings.md) BR-A3) |

## 함수

```ts
// core/auth/
signUpWithEmail(email, password): Promise<User>
signInWithEmail(email, password): Promise<User>
sendPasswordReset(email): Promise<void>
watchAuthSession(): () => void                       // 로그인·연결 상태를 따라 auth.store 를 바꾼다
enterCouple(uid, coupleId): Promise<void>            // 방금 이어짐. 4걸음부터
recheckConnection(uid): Promise<boolean>             // 서버에 남은 연결로 상태를 맞추고, 이어져 있는지 돌려준다
passSetup(step): void                                // 4·5걸음을 마쳤거나 건너뜀. 지금 걸음이 아니면 아무것도 하지 않는다
placeOf(state): Place | null                         // 지금 있어야 할 곳

// core/couple/
ensureUserDoc(uid, displayName): Promise<{ name; coupleId; deleting }>
createInvite(uid): Promise<{ code; expiresAt; coupleId }>
myInvite(uid): Promise<Invite | null>                // 만들어 둔 코드. 만료됐어도 돌려준다
joinByCode(uid, code): Promise<{ coupleId }>         // 실패하면 JoinError(not_found | expired | self | couple_full | already_joined)
readConnection(coupleId): Promise<{ coupleId; ended }>
subscribeCouple(coupleId, cb, onError?): () => void
```

## 쓰기 순서

1. `createInvite`는 `ensureCouple`로 내 커플을 마련한 뒤, 앞 코드를 지우고 새 초대와 `activeInviteCode`를 한 트랜잭션에 쓴다.
2. `joinByCode`는 초대와 커플을 먼저 읽어 쓸 수 있는 코드인지 확인하고, 앞의 연결(끊긴 연결이나 혼자 기다리던 초대)을 놓은 다음, 멤버·사용자·초대를 한 트랜잭션에 쓴다.
3. 규칙은 발급자의 지금 초대를 찾아, 앞(`get`)에서는 쓰지 않은 초대이고 뒤(`getAfter`)에서는 가입자가 쓴 초대인지 견준다. 초대만 쓴 것으로 하거나 멤버만 더할 수 없다.
4. 초대 문서는 커밋한 뒤에 지운다. 쓴 표시가 있어 지우기 전에도 다시 쓸 수 없다(ADR-020).

## BR ↔ 테스트 매핑

| BR | 종류 | 위치 | 테스트 |
|----|------|------|--------|
| BR-SU1 | 단위·화면 | core/auth/session.test.ts, \_\_tests\_\_/app/start-flow.test.tsx | 걸음을 차례로 묻고 이어 감, 상대가 정한 것 확인, 건너뛰기, 앞 연결의 걸음을 잇지 않음, 늦게 끝난 저장, 고르거나 올리는 사이 상대가 정함 |
| BR-SU2 | 단위·화면 | core/auth/errors.test.ts, core/auth/deleteAccount.test.ts, start-flow.test.tsx | 동의해야 누름, 칸 아래 안내, 이미 가입한 이메일, 떠날 때 비밀번호를 비움, 어느 쪽이 틀렸는지 말하지 않음 |
| BR-SU3 | 단위·화면 | core/couple/invite.test.ts, core/couple/timeLeft.test.ts, \_\_tests\_\_/app/couple-connect.test.tsx | '[regression] [BR-SU3] 결함 6…', 남은 시간, 바로 확인, 통째로 붙여 넣기, 거절한 까닭, 확인하는 동안 잠그지 않음, 답만 끊긴 만들기와 넣기, 코드를 읽지 못함, 열기 직전에 들어온 상대 |
| BR-PW2 | 단위·화면 | core/auth/deleteAccount.test.ts, start-flow.test.tsx, settings.test.tsx | 가입하지 않은 이메일도 같은 말, 보내지 못함, 설정에서 보내기 |
| BR-0 | 단위·통합 | core/couple/invite.test.ts, \_\_tests\_\_/integration/couple-real-flow.test.ts | 새 코드를 만들면 새 연결이 대신함, 동시에 만들어도 하나 |
| BR-1 | 단위 | core/couple/ensureUserDoc.test.ts | 로그인 직후 문서 생성, 바꾼 이름을 덮어쓰지 않음 |
| BR-2 | 단위 | core/couple/generateCode.test.ts | 6자리, 헷갈리는 글자 없음 |
| BR-3 | 단위·통합 | core/couple/invite.test.ts, \_\_tests\_\_/integration/couple-invite-flow.test.ts | 다시 들어와도 같은 코드, 다시 만들면 앞 코드 삭제 |
| BR-4 | 단위·통합 | core/couple/joinByCode.test.ts, couple-real-flow.test.ts | 24시간이 지난 코드, 없는 코드 |
| BR-5 | 단위·통합 | core/couple/joinByCode.test.ts, \_\_tests\_\_/integration/couple-join-flow.test.ts, regression-invite-authorization.test.ts | 한꺼번에 성공하거나 실패, 초대 없는 합류와 위조 거절, 지우지 못해도 성공 |
| BR-6 | 단위·화면·통합 | joinByCode.test.ts, couple-connect.test.tsx, regression-invite-authorization.test.ts | 내 코드 거절, 내 코드는 그대로 |
| BR-7 | 단위·통합 | joinByCode.test.ts, regression-invite-authorization.test.ts, hostile-writes.test.ts | 이미 이어진 사람 거절, 참조만 지우기 거절, 두 연결에 걸치기 거절 |
| BR-8 | 단위·통합 | joinByCode.test.ts, regression-invite-authorization.test.ts | 정원, 동시에 합류하면 한 사람만 |
| BR-9 | 통합 | regression-invite-authorization.test.ts, storage-rules.test.ts | 막힌 계정, 보호된 필드 |
| BR-10 | 단위·통합 | core/couple/connection.test.ts, couple-real-flow.test.ts | 혼자 기다리는 것은 연결이 아님 |
| BR-11 | 단위·화면·통합 | core/couple/invite.test.ts, couple-connect.test.tsx, couple-real-flow.test.ts | 내 초대를 거두고 연결, 먼저 들어온 연결을 지킴, 서로의 코드를 함께 넣음 |
| BR-12 | 단위 | core/auth/session.test.ts | '[regression] [BR-12] 인터넷 없이 켜기' |
