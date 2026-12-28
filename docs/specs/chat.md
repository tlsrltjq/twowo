# 스펙: 실시간 채팅

> 짝 문서: `docs/architecture.md` (couples/{coupleId}/messages 서브컬렉션),
> `firestore.rules` (messages 블록), `storage.rules` (chat 이미지 경로),
> `docs/decisions.md` ADR-018 (채팅은 1차 core 기능).

## 개요
커플 두 명이 앱 안에서 텍스트와 이미지를 주고받는 실시간 채팅.
고정 탭 진입, 서브컬렉션 기반. 최신 50개는 실시간으로 구독하고 그 앞은 위로 올리면 50개씩 이어서 불러온다.

## 사용자 스토리
- **US-1**: 텍스트를 입력해 상대방에게 메시지를 보낼 수 있다.
- **US-2**: 사진 라이브러리에서 이미지를 선택해 전송할 수 있다.
- **US-3**: 상대방 메시지는 즉시 화면에 나타난다 (onSnapshot).
- **US-4**: 전송에 실패한 말과 사진은 그 자리에 남고 다시 보낼 수 있다.
- **US-5**: 날짜가 바뀌면 대화 사이에 날짜 구분선이 표시된다.
- **US-6**: 위로 올리면 예전 대화를 처음까지 볼 수 있다.
- **US-7**: 앱을 꺼 둔 동안 온 메시지도 채팅 탭에 표시된다.

## 화면 흐름
```
(tabs)/chat.tsx
  └─ features/chat/ChatScreen
       ├─ 읽는 중         → 진행 표시 (빈 대화 문구를 먼저 보이지 않음)
       ├─ 읽기 실패       → "대화를 불러오지 못했어요" + 다시 시도
       ├─ 오프라인 시작   → "인터넷에 연결되면 대화를 불러올게요"
       ├─ 메시지 없음     → "아직 주고받은 메시지가 없어요"
       ├─ 메시지 있음     → FlatList(inverted) + 날짜 구분선
       │    ├─ 말풍선(나): 오른쪽, accent 색
       │    └─ 말풍선(상대): 왼쪽, surface 색 + 이름 표시
       ├─ 이미지 전송 중  → 말풍선 위 반투명 오버레이 + ActivityIndicator
       ├─ 이미지 실패     → 오버레이 + "재시도" 버튼
       └─ 입력바: [이미지 버튼] [TextInput 멀티라인] [전송 버튼]
```

## 와이어프레임

### ChatScreen
```
┌─ 채팅 ────────────────────────────┐
│                                    │
│              ── 오늘 ──            │
│   [파트너 이름]                    │
│   ┌──────────────────┐            │
│   │ 상대방 메시지     │ 13:24      │
│   └──────────────────┘            │
│                                    │
│           ┌──────────────────┐    │
│  14:05    │   내 메시지       │    │
│           └──────────────────┘    │
│                                    │
│ 빈: 💬 "대화를 시작해보세요"       │
│                                    │
│ ┌──────────────────────────────┐  │
│ │ [📷] [입력창...]       [➤]  │  │
│ └──────────────────────────────┘  │
└────────────────────────────────────┘
```

## 비즈니스 룰
- **BR-1**: 메시지는 `couples/{coupleId}/messages` 서브컬렉션에 저장. coupleId는 부모 경로에서 상속.
- **BR-2**: `senderId`는 반드시 본인 uid — Security Rules가 강제 (`senderId == request.auth.uid`).
- **BR-3**: 텍스트 최대 1000자. 초과 시 `TextInput maxLength`로 입력 차단.
- **BR-4**: 전송 조건 — 텍스트가 비어있으면 `imageUrl`이 있어야 전송 가능. 둘 다 없으면 거부.
- **BR-5**: 최신 50개를 실시간 구독하고(`orderBy createdAt desc, limit 50`), 그 앞은 위로 올릴 때 50개씩 불러온다(`fetchOlderMessages`). 새 말이 와서 실시간 창이 밀려도 이미 본 말은 목록에 남긴다. 오래 끊겼다 돌아와 창과 목록 사이가 비면 창부터 다시 이어 간다.
- **BR-6**: 이미지 전송 시 1080px 기준 압축 + quality 0.7. photoData 원본과 메시지를 한 트랜잭션으로 저장한다. 실패 후 같은 전송 ID로 재시도하면 중복 생성하지 않는다. 대기 사진은 현재 사용자·커플에서만 표시/재시도하며 앱 종료 후 자동 복구는 미지원이다.
- **BR-7**: 메시지 수정/삭제 불가 (`update: if false`, `delete: if false`).
- **BR-8**: 날짜 구분선 — "오늘" / "어제" / 같은 연도는 "M월 D일" / 다른 연도는 "YYYY년 M월 D일".
- **BR-9**: 텍스트 전송은 서버 응답을 기다리지 않는다. 오프라인이면 기기에서 대기하다 연결될 때 보내고, 그동안 말풍선을 흐리게 둔다. 서버가 거부하면 흐린 말풍선과 "보내지 못했어요 · 다시 보내기"를 남긴다(시스템 창과 입력창 복원은 쓰지 않는다). 이미지 전송 실패 시 말풍선에 재시도 버튼.
- **BR-10**: 읽는 중, 읽기 실패, 오프라인이라 모름, 대화 없음을 구분해 보여 준다.
- **BR-11**: 사람마다 마지막으로 읽은 상대 메시지의 시각을 `couples/{coupleId}/readStates/{uid}`에 저장한다. 뒤로 가지 않는다. 안 읽은 수는 그 뒤에 온 상대 메시지 수(최대 10)다. 채팅을 보고 있고 앱이 앞에 있을 때만 읽음으로 남긴다.

## Edge case
| 상황 | 동작 |
|------|------|
| 이미지 권한 거부 | Alert "사진 접근 권한이 필요해요" (재요청 X) |
| 텍스트 + 이미지 동시 전송 시도 | 이미지 버튼과 전송 버튼이 별도 — 동시 시도 불가 |
| 전송 단추를 연달아 누름 | 누르는 즉시 입력을 비워 한 번만 보낸다 |
| 이미지 업로드 중 앱 백그라운드 | 업로드 완료 시 말풍선 정상 표시 (비동기 처리) |
| 이전 대화를 불러오다 끊김 | 맨 위에 "이전 대화 다시 불러오기" |
| 오프라인에서 보낸 뒤 앱을 끔 | 대기하던 말은 사라진다 (Firestore 메모리 캐시) |

## API 시그니처 (TypeScript)
```ts
// features/chat/index.ts

interface Message {
  id: string;
  senderId: string;
  text: string;
  imageUrl?: string;
  createdAt: Date | null;
  pending?: boolean;          // 아직 서버가 받지 않은 내 메시지
}

interface ChatPage {
  messages: Message[];        // 최신순
  cursor: QueryDocumentSnapshot | null;
  hasMore: boolean;
  fromCache: boolean;         // 서버와 맞춰 보지 못한 결과
}

interface PendingImage {
  tempId: string;
  senderId: string;
  localUri: string;
  status: 'uploading' | 'failed';
}

export function subscribeMessages(
  coupleId: string,
  cb: (page: ChatPage) => void,
  onError?: (error: Error) => void,
): () => void

export async function fetchOlderMessages(
  coupleId: string,
  cursor: QueryDocumentSnapshot,
): Promise<ChatPage>

export async function sendMessage(
  coupleId: string,
  senderId: string,
  text: string,
): Promise<void>

export async function sendImageMessage(
  coupleId: string,
  senderId: string,
  localUri: string,
): Promise<void>

// 읽은 시각과 안 읽은 수(최대 10)
export interface UnreadChat { count: number; latest: Timestamp | null }
export async function markChatRead(coupleId: string, uid: string, readUpTo: Timestamp): Promise<void>
export function subscribeUnread(coupleId: string, uid: string, cb: (unread: UnreadChat) => void): () => void

// features/chat/useUnreadChat.ts — 채팅 탭 배지. viewing 이면 온 말을 바로 읽음으로 남긴다
export function useUnreadChat(coupleId: string | null, uid: string | null, viewing: boolean): number
```

## Firestore 쓰기 패턴
```ts
// 텍스트 전송
await addDoc(collection(db, 'couples', coupleId, 'messages'), {
  senderId,
  text: text.trim(),
  createdAt: serverTimestamp(),
});

// 이미지 전송 — 사진 원본(photoData)과 메시지를 한 트랜잭션으로 (ADR-032)
await runTransaction(db, async tx => {
  if ((await tx.get(msgRef)).exists()) return;   // 같은 전송 ID 재시도
  tx.set(photo.ref, photo.data);
  tx.set(msgRef, { senderId, text: '', imageUrl: photo.url, createdAt: serverTimestamp() });
});
```

## 다른 기능과의 연계
- **탭 바**: `useUnreadChat`으로 채팅 탭 배지 표시.
- **사이드바**: 없음 — 채팅은 고정 탭.

## 테스트
- `subscribeMessages`: 최신 50개 역순 반환, coupleId 불일치 시 빈 배열.
- `sendMessage`: text trim 적용, 빈 문자열 전송 시 Firestore rules 거부.
- Security Rules: 다른 커플 메시지 read/write → PERMISSION_DENIED.

## BR ↔ 테스트 매핑
| BR | 종류 | 위치 | 테스트 이름 |
|----|------|------|-------------|
| BR-1 | 단위 | features/chat/__tests__/subscribeMessages.test.ts | '[BR-1] couples/{coupleId}/messages 서브컬렉션 구독' |
| BR-2 | 통합 | __tests__/integration/security-rules.test.ts | '[BR-2] 타인 senderId로 메시지 생성 → PERMISSION_DENIED' |
| BR-3 | 단위 | features/chat/__tests__/sendMessage.test.ts | '[BR-3] 1001자 텍스트 전송 거부' |
| BR-4 | 통합 | __tests__/integration/security-rules.test.ts | '[BR-4] 텍스트·imageUrl 모두 없으면 rules 거부' |
| BR-5 | 단위 | features/chat/__tests__/subscribeMessages.test.ts / history.test.ts / ChatScreen.test.tsx | '[BR-5] limit(50) 쿼리 생성', '[BR-5] 대화 목록 합치기', '[regression] [BR-5] 이전 대화 이어 보기' |
| BR-5 | 통합 | __tests__/integration/chat-history.test.ts | '[BR-5] 최신 50개 다음을 50개씩 끝까지 이어서 불러온다' |
| BR-6 | 단위 | features/chat/__tests__/sendImageMessage.test.ts | '[BR-6] 이미지 1080px 압축 후 Storage 업로드' |
| BR-7 | 통합 | __tests__/integration/security-rules.test.ts | '[BR-7] 메시지 update/delete → PERMISSION_DENIED' |
| BR-8 | 단위 | features/chat/__tests__/ChatScreen.test.tsx | '[BR-8] 날짜 구분선 오늘/어제/날짜 형식' |
| BR-9 | 단위 | features/chat/__tests__/ChatScreen.test.tsx | '[regression] [BR-9] 텍스트 전송' |
| BR-10 | 단위 | features/chat/__tests__/ChatScreen.test.tsx | '[BR-10] 읽는 중·빈 대화·오류를 나눠 보여 준다' |
| BR-10 | 통합 | __tests__/integration/chat-history.test.ts | '[BR-10] 읽을 수 없으면 빈 대화가 아니라 오류로 알린다' |
| BR-11 | 단위 | features/chat/__tests__/useUnreadChat.test.ts | '[regression] [BR-11] 안 읽은 수와 읽음 표시' |
| BR-11 | 통합 | __tests__/integration/chat-history.test.ts | '[BR-11] 앱이 꺼져 있던 동안 온 메시지도 센다' 외 3건 |
| BR-6 | 통합 | __tests__/integration/photo-recovery.test.ts | 메시지 거부 시 원본도 미저장·같은 전송 ID 중복 방지 |
