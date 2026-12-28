# 스펙: 칭찬 저금통 (compliment-jar)

> 짝 문서: `architecture.md` (compliments), `firestore.rules`, `feature-registry/registry.ts`.

## 개요
서로에게 칭찬/감사 메시지를 저금통에 넣어두고 언제든 꺼내볼 수 있는 기능.
축적되는 칭찬이 관계의 긍정적 자산이 된다.

## 사용자 스토리
- **US-1**: 오늘 고마웠던 일, 칭찬하고 싶은 점을 상대에게 넣어둔다.
- **US-2**: 기분이 좋지 않거나 생각이 나면 저금통을 열어 쌓인 칭찬을 읽는다.
- **US-3**: 내가 쓴 칭찬과 상대가 써준 칭찬을 구분해서 볼 수 있다.

## 화면 흐름
```
[사이드바/실험실] → [ComplimentJarScreen]
  ├── 상단: 저금통 이미지(이모지) + 총 개수
  ├── 탭: 💝 받은 칭찬 | ✏️ 내가 쓴 칭찬
  ├── FlatList — ComplimentCard (텍스트 + 날짜)
  ├── 빈: EmptyState
  └── FAB(+) → 작성 모달
        └── TextInput → [저금하기] → 저장 후 목록 갱신
```

## 와이어프레임
### ComplimentJarScreen
```
┌─ 칭찬 저금통 ────────────────────┐
│ [← 뒤로]    칭찬 저금통  [공]    │
│ 🫙 우리가 쌓은 칭찬 N개          │
│ ┌───────────────────────────┐    │
│ │ 💝 받은 칭찬 | ✏️ 내가 쓴 │    │ ← 탭
│ └───────────────────────────┘    │
│ ─── FlatList ───                 │
│ [ComplimentCard]                 │
│  "오늘 밥 차려줘서 너무 고마워"  │
│   2026-06-09 · OO이 씀            │
│ ──────────────────               │
│ 빈: EmptyState(리본+문구)        │
│ 로딩: Skeleton 3개               │
│                           [＋]   │ ← FAB
└──────────────────────────────────┘
```
### 작성 모달 (BottomSheet 없이 Alert+TextInput 사용)
```
┌─ 칭찬 저금하기 ──────────────────┐
│ TextInput "상대에게 전하고 싶은…" │
│ 0/150                [취소][저금하기]│
└──────────────────────────────────┘
```
- 탭 전환: received(내게 온 것) / sent(내가 쓴 것)
- FAB: 새 칭찬 작성 (항상 표시, 탭 무관)

## 비즈니스 룰
- **BR-CJ1**: 칭찬 1개 = 최대 150자. 공백만 금지.
- **BR-CJ2**: 저장된 칭찬은 삭제 불가. 수정 불가. (모아두는 느낌)
- **BR-CJ3**: 수신자(toUid) = 상대방. 내가 쓰는 칭찬은 항상 상대방에게.
- **BR-CJ4**: 실시간 구독 — 상대가 새 칭찬을 쓰면 즉시 목록에 나타남.
- **BR-CJ5**: 목록은 최신순(createdAt DESC).
- **BR-CJ6**: 새 칭찬은 `readAt: null`로 저장하고, 받은 사람이 읽은 시각을 한 번만 적는다. 글은 고칠 수 없다. 안 읽은 칭찬은 오래된 것부터 구독해 오늘 탭과 우리 탭에 코랄로 알린다. 이 칸이 생기기 전의 칭찬은 읽은 것으로 본다.

## Edge case
| 상황 | 동작 |
|------|------|
| 네트워크 단절 | 오프라인 캐시 반영, 복귀 시 동기화 |
| 150자 초과 | TextInput maxLength + 버튼 비활성화 |
| 파트너 없음 | coupleId 없으면 화면 진입 불가 |

## API 시그니처
```ts
// features/compliment-jar/index.ts

export interface Compliment {
  id: string;
  coupleId: string;
  fromUid: string;
  toUid: string;
  text: string;
  createdAt: Date;
}

export async function addCompliment(
  coupleId: string,
  fromUid: string,
  toUid: string,
  text: string,
): Promise<void>

export function subscribeCompliments(
  coupleId: string,
  cb: (compliments: Compliment[]) => void,
): () => void
```

## Firestore 쓰기 패턴
```ts
// auto-ID addDoc — 삭제/수정 없음
await addDoc(collection(db, 'compliments'), {
  coupleId, fromUid, toUid, text: text.trim(),
  createdAt: serverTimestamp(),
});
```

## 데이터 모델
### compliments
```
id: string              // auto-ID
coupleId: string
fromUid: string
toUid: string
text: string            // max 150자
readAt: Timestamp | null // 받은 사람이 읽은 시각. 예전 문서에는 없다
createdAt: Timestamp    // 정렬 기준
```

## 보안 규칙
```
match /compliments/{docId} {
  allow read:   if isMyCouple(resource.data.coupleId);
  allow create: if isMyCouple(request.resource.data.coupleId)
                && request.resource.data.fromUid == request.auth.uid
                && request.resource.data.text.size() <= 150;
  allow update: 받은 사람이 비어 있던 readAt 을 지금 시각으로 한 번 적을 때만
  allow delete: if false;
}
```

## 다른 기능과의 연계
- **우리 탭**: 쌓는 기록의 한 줄. 안 읽은 칭찬이 있으면 맨 위로 온다([us.md](./us.md) BR-US2)
- **오늘 탭**: 안 읽은 칭찬이 있으면 "새 칭찬 열어 보기"([today.md](./today.md) BR-TD2)

## 테스트
- **단위**: `features/compliment-jar/__tests__/addCompliment.test.ts` — BR-CJ1(150자/공백), BR-CJ3(toUid)
- **단위**: `features/compliment-jar/__tests__/subscribeCompliments.test.ts` — BR-CJ4(실시간), BR-CJ5(정렬)

## BR ↔ 테스트 매핑
| BR | 종류 | 위치 | 테스트 이름 |
|----|------|------|-------------|
| BR-CJ1 | 단위 | features/compliment-jar/__tests__/addCompliment.test.ts | '[BR-CJ1] 151자 reject / 공백 reject' |
| BR-CJ2 | 단위 | features/compliment-jar/__tests__/addCompliment.test.ts | '[BR-CJ2] addCompliment은 addDoc 사용 (수정/삭제 API 없음)' |
| BR-CJ3 | 단위 | features/compliment-jar/__tests__/addCompliment.test.ts | '[BR-CJ3] toUid 필드가 상대방 uid로 저장' |
| BR-CJ4 | 단위 | features/compliment-jar/__tests__/subscribeCompliments.test.ts | '[BR-CJ4] 새 칭찬 추가 후 콜백 호출' |
| BR-CJ5 | 단위 | features/compliment-jar/__tests__/subscribeCompliments.test.ts | '[BR-CJ5] createdAt DESC 정렬 확인' |
| BR-CJ6 | 화면·통합 | \_\_tests\_\_/app/today.test.tsx, us.test.tsx, \_\_tests\_\_/integration/daily-rules.test.ts | 안 읽은 칭찬이 앞에 옴, 받은 사람만 한 번 읽음, 옛 칭찬은 새것으로 세지 않음 |

## 화면 설계 (2026-12-28 확정)

> 2026-12-28에 화면별로 확정한 설계다. **상태: 미구현.** 구현하면서 위의 화면 흐름·와이어프레임·BR과 매핑 표를 이 설계에 맞추고 이 줄의 상태를 바꾼다. 위 내용과 다르면 이 절이 앞선다. 공통 원칙·크기·데이터 변경 모음은 [화면 개편](./redesign.md)에 있다.

### 칭찬 저금통

바꿀 점:

- 맨 위에 칭찬 하나를 크게(17) 둡니다. 안 읽은 것이 있으면 그것, 없으면 가장 최근에 받은 것.
- 새로 온 칭찬에는 코랄 점과 "지우가 새로 넣었어요". 화면에서 본 순간 읽음으로 바뀝니다.
- "하나 꺼내 보기": 받은 칭찬 중 하나를 무작위로 위 자리에 꺼냅니다. 쌓아 두고 다시 읽는 이유를 만듭니다.
- 탭은 "받은 23" · "넣은 31"처럼 개수를 붙입니다. 합계 문구는 뺍니다.
- 입력은 아래 고정. "지우에게 칭찬 넣기".
- 넣은 뒤에는 고치거나 지울 수 없습니다. 처음 넣을 때 한 번 "넣으면 꺼낼 수 없어요"를 알려 줍니다.
- 안 읽은 칭찬이 있으면 우리 탭의 칭찬 저금통 줄과 오늘 탭에 코랄로 나옵니다.

상태별 모습:

| 상태 | 모습 |
| --- | --- |
| 받은 것 없음 | 큰 자리에 "아직 비어 있어요. 먼저 하나 넣어 볼까요" |
| 새 칭찬 있음 | 코랄 점, 큰 글씨 |
| 새 칭찬 여러 개 | 가장 오래된 안 읽은 것부터, "2개 더 있어요" |
| 받은 것 1개 | "하나 꺼내 보기"를 숨김 |
| 넣은 탭 | 내가 넣은 목록. 상대가 읽었으면 "읽음" |
| 보내기 실패 | 입력을 지우지 않고 "넣지 못했어요. 다시 눌러 주세요" |

데이터 영향: `compliments`에 읽은 시각 필드를 추가하고, 받는 사람이 그 필드만 고칠 수 있게 규칙을 엽니다. 목록이 페이지 없이 전부 내려오므로 개수가 늘면 나눠 불러옵니다.
