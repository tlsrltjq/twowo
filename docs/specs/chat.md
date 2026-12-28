# 스펙: 채팅

> 2026-12-28에 화면별로 확정하고 2026-12-29에 다시 만들었다. 공통 원칙과 크기는 [화면 개편](./redesign.md)에 있다.
> 화면은 `app/(tabs)/chat.tsx`와 `features/chat/`에 있다. 짝 문서는 `docs/architecture.md`의 messages·readStates와 `firestore.rules`, 결정 사유는 ADR-018·032·035·043이다.

## 하는 일

두 사람이 글과 사진을 주고받는다. 사진은 크게 보이고, 말마다 하트를 남기거나 복사하거나 하나를 위에 고정할 수 있다.

## 화면

위에서 아래 순서다.

1. 머리말: 상대 프로필(32), 이름(17), 상대가 오늘 남긴 한 줄. 상태 한 줄 기능을 끄면 그 줄은 빠진다.
2. 고정한 말 한 줄. 누르면 그 말로 가고 잠깐 코랄 테두리가 둘린다. 길게 누르면 그 말의 메뉴가 열린다. 고정한 것이 없으면 줄이 없다.
3. 대화. 내 말은 오른쪽 검은 말풍선, 상대의 말은 왼쪽 회색 말풍선이고 이름은 넣지 않는다. 5분 안에 이어 보낸 말은 한 묶음으로 붙이고 시각은 묶음 끝에 한 번만 둔다. 내 마지막 말을 상대가 읽었으면 "읽음"이 붙는다.
4. 사진은 말풍선 없이 200×150으로 그린다. 누르면 그 사진부터 [사진 보기](./photo-viewer.md)가 열린다.
5. 아래에 고정한 입력: 카메라, 입력 칸, 보내기. 카메라는 앨범에서 고르기(열 장까지)와 사진 찍기를 묻는다.

말풍선을 길게 누르면 시트에 그 말과 "하트 남기기", "복사하기"(글만), "위에 고정하기"가 나온다. 메시지 지우기는 넣지 않았다.

올려 보는 중에는 아래에 "맨 아래로" 단추가 뜨고, 그사이 상대의 말이 오면 코랄색 "새 메시지"로 바뀐다. 보던 자리는 움직이지 않는다.

| 상태 | 모습 |
| --- | --- |
| 읽는 중 | 말풍선 모양의 회색 자리. 빈 대화 문구를 먼저 보이지 않는다 |
| 대화 없음 | 가운데에 상대 프로필과 "지우에게 첫 마디를 건네 볼까요" |
| 읽지 못함 | "대화를 불러오지 못했어요"와 다시 시도 |
| 인터넷 없이 열어 대화가 있는지 모름 | "인터넷에 연결되면 대화를 불러올게요" |
| 이전 대화 불러오는 중 | 맨 위에 작은 진행 표시 |
| 이전 대화를 읽지 못함 | 맨 위에 "이전 대화를 불러오지 못했어요"와 다시 시도. 연결이 돌아오면 스스로 다시 읽는다 |
| 더 없음 | 맨 위에 "12월 20일에 대화를 시작했어요" |
| 보내는 중 | 말풍선을 흐리게. 사진은 가운데에 진행 표시 |
| 인터넷 끊김 | 머리말 아래 띠. 보낸 말과 사진은 흐리게 두고 그 아래 "연결되면 보낼게요" |
| 보내지 못함 | 흐린 말풍선 아래 "보내지 못했어요 · 다시 보내기 · 지우기". 시스템 창은 쓰지 않는다 |
| 고정한 말이 너무 멀리 있음 | 대화를 옮기지 않고 시트에 그 말만 펼쳐 보인다 |
| 카메라 권한 거부 | 설정에서 켜는 방법을 안내한다. 앨범은 고른 사진만 받으므로 권한이 필요 없다 |

"복사했어요"와 "하트를 저장하지 못했어요" 같은 짧은 알림은 대화 위쪽에 잠깐 뜨고, 소리로 읽을 때도 들린다.

## 비즈니스 룰

- **BR-1**: 메시지는 `couples/{coupleId}/messages`에 저장한다. 커플은 경로가 정한다.
- **BR-2**: `senderId`는 본인이다. 보안 규칙이 막는다.
- **BR-3**: 글은 1,000자까지다. 입력 칸에서 더 적을 수 없다.
- **BR-4**: 빈 말은 보내지 않는다. 글이 비어 있으면 사진이 있어야 한다.
- **BR-5**: 최신 50개를 실시간으로 구독하고, 그 앞은 위로 올릴 때 50개씩 이어서 읽는다. 읽지 못하면 "다시 시도"를 누르거나 연결이 돌아올 때 다시 읽는다. 새 말이 와서 실시간 창이 밀려도 이미 본 말은 목록에 남긴다. 오래 끊겼다 돌아와 창과 목록 사이가 비면 창부터 다시 이어 간다.
- **BR-6**: 사진은 긴 변 1080px·품질 0.7의 원본과, 대화에 그릴 480px의 작은 사진(8만 자 이하)을 만든다. 원본 문서와 메시지를 한 트랜잭션으로 저장하고 작은 사진은 메시지 안에 넣는다. 한 번에 열 장까지 고르고, 고른 순서대로 한 장씩 올린다. 위치 같은 덧붙은 정보는 싣지 않는다.
- **BR-7**: 보낸 말은 고치거나 지울 수 없다. 바꿀 수 있는 것은 하트뿐이고 그것도 자기 것만이다. 계정을 지우는 사람만 자기 말을 지운다(lab-settings BR-A4).
- **BR-8**: 날이 바뀐 첫 말 위에 날짜를 적는다. "오늘", "어제", "12월 24일", 해가 다르면 "2025년 12월 24일". 하루는 한국 시각으로 센다.
- **BR-9**: 보내기는 서버 응답을 기다리지 않는다. 누르면 입력을 비우고 바로 대화에 올린다. 끊겨 있으면 기다렸다가 연결되면 고른 순서대로 보낸다. 사진 여러 장을 올리다 끊기면 거기서 멈추고, 이어지면 그 사진부터 마저 보낸다. 서버가 거절하면 그 자리에 남기고 다시 보내거나 지울 수 있게 한다. 새로 쓰던 글은 건드리지 않는다. 보내기 전에 ID를 정해 두므로 몇 번을 다시 보내도 한 번만 남는다. 커플이나 계정이 바뀌면 남아 있던 것을 보이지도 보내지도 않는다.
- **BR-10**: 읽는 중, 읽지 못함, 오프라인이라 모름, 대화 없음을 서로 다르게 보여 준다. 이 기기에 새 말 몇 개만 남아 있을 때는 그것을 대화 전체로 보지 않는다. "대화를 시작했어요"를 두지 않고 맨 위에 "인터넷에 연결되면 이전 대화를 불러올게요"를 둔다.
- **BR-11**: 사람마다 마지막으로 읽은 상대 말의 시각을 `couples/{coupleId}/readStates/{uid}`에 저장한다. 뒤로 가지 않는다. 채팅을 보고 있고 앱이 앞에 있을 때만 남긴다. 채팅 탭의 점은 그 뒤에 온 상대의 말이 있을 때, "읽음"은 상대의 시각이 내 마지막 말까지 왔을 때 나온다.
- **BR-12**: 하트는 누구의 말에나 사람마다 하나씩 남기고 거둔다. 누르는 즉시 바뀌고, 저장하지 못하면 되돌리고 알린다. 아직 서버에 없는 말에는 남길 수 없다.
- **BR-13**: 고정하는 말은 두 사람이 함께 하나다. 새로 고정하면 앞의 것이 풀린다. 고정한 말이 아직 읽지 않은 앞쪽에 있으면 거기까지 한 번에 이어 읽는다. 이전 대화를 읽는 중이면 끝난 뒤에 이어 간다. 500개보다 멀면 읽지 않고 그 말만 펼쳐 보인다. 끊겨서 읽지 못하면 알린다. 지워진 말이면 줄을 두지 않는다.
- **BR-14**: 글만 복사할 수 있다. 사진은 크게 보기에서 저장한다.
- **BR-15**: 같은 사람이 같은 날 5분 안에 이어 보낸 말은 한 묶음이다. 시각은 묶음 끝에 한 번만 둔다.
- **BR-16**: 올려 보는 중에 새 말이 와도 보던 자리를 지킨다. 상대의 말이면 "새 메시지"를 띄우고, 누르면 맨 아래로 간다. 내가 보내면 그 말이 목록에 오른 뒤에 맨 아래로 바로 옮긴다.
- **BR-17**: 머리말의 한 줄은 상대가 오늘 남긴 상태다. 오늘 것이 없거나 그 기능이 꺼져 있으면 두지 않는다.

## Edge case

| 상황 | 동작 |
| --- | --- |
| 보내기를 연달아 누름 | 누르는 즉시 입력이 비므로 한 번만 간다 |
| 끊긴 채 보내고 앱을 끔 | 기다리던 말과 사진은 사라진다. 휴대폰에 저장해 두지 않는다(Firestore 메모리 캐시) |
| 올리는 중에 끊김 | 실패가 아니라 "연결되면 보낼게요"로 바뀌고, 연결되면 다시 올린다 |
| 저장은 됐는데 응답을 받지 못함 | 같은 ID로 다시 보내므로 둘이 되지 않는다 |
| 최신 50개보다 앞의 말에 상대가 하트를 남김 | 바로 보이지 않고, 대화를 새로 읽을 때 보인다 |
| 2026-12-29 앞에 보낸 사진 | 작은 사진이 없어 원본을 읽어 그린다 |
| 고정한 말이 사진 | 작은 사진과 "사진"으로 적는다 |
| 자판이 떠 있을 때 카메라를 누름 | 자판을 내린 뒤에 묻는다. 함께 열면 돌아올 때 자판이 다시 올라온다 |

## 함수

```ts
// features/chat/index.ts
subscribeMessages(coupleId, cb: (page: ChatPage) => void, onError?): () => void
fetchOlderMessages(coupleId, cursor): Promise<ChatPage>
fetchBackTo(coupleId, cursor, at: Date): Promise<ChatPage | null>     // 500개보다 멀면 null
subscribeMessage(coupleId, id, next, fail?): () => void
newMessageId(coupleId): string
sendMessage(coupleId, senderId, text, id?): Promise<void>
sendImageMessage(coupleId, senderId, { uri, width?, height? }, operationId?): Promise<void>
setHeart(coupleId, messageId, uid, on: boolean): Promise<void>
pinMessage(coupleId, messageId | null): Promise<void>
markChatRead(coupleId, uid, readUpTo: Timestamp): Promise<void>
subscribeReadUpTo(coupleId, partnerUid, next: (at: Date | null) => void, fail?): () => void
subscribeUnread(coupleId, uid, cb: (unread: UnreadChat) => void): () => void
```

- `useChatMessages`: 실시간 창과 이어 읽은 대화를 하나로 합친다.
- `useOutbox`: 아직 대화에 오르지 않은 내 것(보내지 못한 말, 올리는 중이거나 기다리는 사진).
- `useUnreadChat`: 채팅 탭의 점. 채팅을 보고 있으면 온 말을 바로 읽음으로 남긴다.
- `rows.ts`: 날짜, 묶음, "읽음"이 놓일 자리를 정한다.

## BR ↔ 테스트 매핑

| BR | 종류 | 위치 | 테스트 |
|----|------|------|--------|
| BR-1 | 단위 | features/chat/\_\_tests\_\_/subscribeMessages.test.ts | '[BR-1] couples/{coupleId}/messages 서브컬렉션 구독' |
| BR-2 | 통합 | \_\_tests\_\_/integration/security-rules.test.ts | '[BR-2] 타인 senderId로 메시지 생성 → PERMISSION_DENIED', 본인은 허용 |
| BR-3 | 단위 | sendMessage.test.ts | '[BR-3] 1001자 텍스트 전송 시 reject', 1000자는 허용 |
| BR-4 | 통합·화면 | security-rules.test.ts, \_\_tests\_\_/app/chat.test.tsx | '[BR-4] text·imageUrl 모두 없으면 rules 거부', 빈 말은 보내지 않음 |
| BR-5 | 단위·화면·통합 | subscribeMessages.test.ts, history.test.ts, chat.test.tsx, \_\_tests\_\_/integration/chat-history.test.ts | '[BR-5] 대화 목록 합치기', '[regression] [BR-5] 이전 대화 이어 보기', 50개씩 끝까지, 읽지 못한 뒤 되풀이하지 않음 |
| BR-6 | 단위·화면·통합 | sendImageMessage.test.ts, chat.test.tsx, core/photos/\_\_tests\_\_/pick.test.ts, chat-reactions.test.ts, photo-recovery.test.ts | 두 크기, 고른 순서, 위치 정보 없음, 큰 것 거절, 거부되면 원본도 남지 않음 |
| BR-7 | 통합 | security-rules.test.ts, chat-reactions.test.ts | '[BR-7] 메시지 update → PERMISSION_DENIED', delete, 하트를 핑계로 고치지 못함 |
| BR-8 | 단위·화면 | rows.test.ts, chat.test.tsx | '[BR-8] 날짜 한 줄' |
| BR-9 | 단위·화면 | sendMessage.test.ts, chat.test.tsx | '[regression] [BR-9] 말 보내기', '[BR-9] 같은 ID 로 다시 보내면 둘이 되지 않는다', 기다렸다가 순서대로, 보내다 끊기면 그 사진부터, 고르는 사이에 이어지면 바로 |
| BR-10 | 화면·통합 | chat.test.tsx, chat-history.test.ts | '[BR-10] 읽는 중·빈 대화·오프라인·오류를 나눠 보여 준다', 일부만 남아 있을 때, 빈 대화가 이어진 뒤 |
| BR-11 | 단위·화면·통합 | useUnreadChat.test.ts, rows.test.ts, chat.test.tsx, chat-history.test.ts, chat-reactions.test.ts | '[regression] [BR-11] 안 읽은 수와 읽음 표시', '[BR-11] 읽음', 앱이 꺼져 있던 동안 온 말 |
| BR-12 | 단위·화면·통합 | history.test.ts, chat.test.tsx, chat-reactions.test.ts | 남기고 거둠, 되돌리고 알림, 상대의 것은 바꾸지 못함 |
| BR-13 | 화면·통합 | chat.test.tsx, chat-reactions.test.ts | '[BR-13] 고정', '[chat BR-13] 고정한 말로 가기', 이전 대화를 읽는 중에 눌러도 |
| BR-14 | 화면 | chat.test.tsx | '[BR-14] 글을 복사하고, 사진에는 복사가 없다' |
| BR-15 | 단위·화면 | rows.test.ts, chat.test.tsx | '[BR-15] 묶음' |
| BR-16 | 화면 | chat.test.tsx | '[BR-16] 올려 보는 중에 상대의 말이 오면 "새 메시지"가 뜨고, 누르면 맨 아래로 간다', 올려 보다가 보내면 그 말이 오른 뒤에 |
| BR-17 | 화면 | chat.test.tsx | '[BR-17] 머리말에 상대가 오늘 남긴 한 줄을 두고, 그 기능을 끄면 뺀다' |

보던 자리가 움직이지 않는 것(BR-16)과 고정한 말로 옮겨 가는 것(BR-13)은 목록의 실제 움직임이라 시뮬레이터에서 눌러 확인했다(2026-12-29, iPhone 17e). 두 사람이 주고받는 흐름은 `docs/two-account-qa.md`에 있다.
