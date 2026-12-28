# 스펙: 선물 위시리스트 (gift-wishlist)

> 짝 문서: `architecture.md` (wishlistItems), `firestore.rules`, `feature-registry/registry.ts`.

## 개요
상대방이 원하는 선물을 미리 알고 챙겨줄 수 있는 위시리스트 기능.
기념일/생일 전에 상대방 위시리스트를 보고 선물을 고른다.

## 사용자 스토리
- **US-1**: 갖고 싶은 것을 위시리스트에 추가해두면 상대방이 확인하고 선물로 준비할 수 있다.
- **US-2**: 상대방 위시리스트를 보며 선물 아이디어를 얻는다.
- **US-3**: 선물을 받으면 "받았어!" 버튼으로 완료 표시.

## 화면 흐름
```
[사이드바/실험실] → [GiftWishlistScreen]
  ├── 탭: 🎁 상대방 위시리스트 | ✏️ 내 위시리스트
  ├── FlatList — WishlistItem (이름·메모·가격대·받음여부)
  ├── 빈: EmptyState
  └── FAB(+, 내 탭에서만) → 입력 모달
        └── 이름, 메모(선택), 가격대(선택) → 저장
```

## 와이어프레임
### GiftWishlistScreen
```
┌─ 선물 위시리스트 ─────────────────┐
│ [← 뒤로]    선물 위시리스트       │
│ ┌─────────────────────────────┐  │
│ │ 🎁 상대방  | ✏️ 내 목록    │  │ ← 탭
│ └─────────────────────────────┘  │
│ [WishlistCard]                    │
│  🎀 에어팟 프로                   │
│  ~30만원대  · "화이트 색상이면 좋겠어" │
│  [받았어! ✅]  ← 상대 탭에서만   │
│                                   │
│ 빈: EmptyState                    │
│ 로딩: Skeleton 3개                │
│                          [＋](내 탭) │
└──────────────────────────────────┘
```
### 입력 모달
```
┌─ 갖고 싶은 것 추가 ──────────────┐
│ 이름* (max60)                     │
│ 메모 선택 (max100)                │
│ 가격대 선택 (max30)               │
│            [취소][추가하기]       │
└──────────────────────────────────┘
```

## 비즈니스 룰
- **BR-GW1**: 아이템 이름 1~60자. 공백만 금지.
- **BR-GW2**: 메모 최대 100자(선택), 가격대 최대 30자(선택).
- **BR-GW3**: 각 사람은 본인 위시리스트만 추가/삭제 가능.
- **BR-GW4**: "받았어!" = `received: true` 플래그. 상대방 탭에서만 버튼 노출, 본인이 클릭.
- **BR-GW5**: 실시간 구독. 상대방이 추가하면 즉시 탭에 반영.
- **BR-GW6**: 삭제는 본인 아이템만 (received 상태 무관).

## Edge case
| 상황 | 동작 |
|------|------|
| 이름 없이 저장 | 버튼 비활성화 |
| 이미 received된 항목 재클릭 | 토글 OFF (received: false 로 되돌림) |
| 파트너 없음 | coupleId 없으면 진입 불가 |

## API 시그니처
```ts
// features/gift-wishlist/index.ts

export interface WishlistItem {
  id: string;
  coupleId: string;
  addedBy: string;       // 이 아이템 주인 (원하는 사람)
  name: string;
  memo?: string;
  priceRange?: string;
  received: boolean;
  createdAt: Date;
}

export async function addWishlistItem(
  coupleId: string,
  addedBy: string,
  name: string,
  memo?: string,
  priceRange?: string,
): Promise<void>

export async function toggleReceived(id: string, received: boolean): Promise<void>

export async function deleteWishlistItem(id: string): Promise<void>

export function subscribeWishlist(
  coupleId: string,
  cb: (items: WishlistItem[]) => void,
): () => void
```

## Firestore 쓰기 패턴
```ts
// 추가
await addDoc(collection(db, 'wishlistItems'), {
  coupleId, addedBy, name, received: false,
  createdAt: serverTimestamp(),
  ...(memo ? { memo } : {}),
  ...(priceRange ? { priceRange } : {}),
});
// 받음 토글
await updateDoc(doc(db, 'wishlistItems', id), { received });
```

## 데이터 모델
### wishlistItems
```
id: string
coupleId: string
addedBy: string         // 아이템 소유자
name: string            // max 60자
memo?: string           // max 100자
priceRange?: string     // max 30자
received: boolean       // default false
createdAt: Timestamp
```

## 보안 규칙
```
match /wishlistItems/{docId} {
  allow read:   if isMyCouple(resource.data.coupleId);
  allow create: if isMyCouple(request.resource.data.coupleId)
                && request.resource.data.addedBy == request.auth.uid
                && request.resource.data.name.size() <= 60;
  // 받음 토글: 커플 멤버면 가능 (파트너가 "받았어!" 누름)
  allow update: if isMyCouple(resource.data.coupleId)
                && request.resource.data.addedBy == resource.data.addedBy
                && request.resource.data.name == resource.data.name;
  allow delete: if resource.data.addedBy == request.auth.uid;
}
```

## 다른 기능과의 연계
- **실험실 탭**: `status: 'experimental'`, 사이드바 진입

## 테스트
- **단위**: `features/gift-wishlist/__tests__/addWishlistItem.test.ts` — BR-GW1(60자), BR-GW3
- **단위**: `features/gift-wishlist/__tests__/subscribeWishlist.test.ts` — BR-GW5(실시간)

## BR ↔ 테스트 매핑
| BR | 종류 | 위치 | 테스트 이름 |
|----|------|------|-------------|
| BR-GW1 | 단위 | features/gift-wishlist/__tests__/addWishlistItem.test.ts | '[BR-GW1] 61자 reject / 공백 reject' |
| BR-GW2 | 단위 | features/gift-wishlist/__tests__/addWishlistItem.test.ts | '[BR-GW2] memo/priceRange 저장 확인' |
| BR-GW3 | 단위 | features/gift-wishlist/__tests__/addWishlistItem.test.ts | '[BR-GW3] addedBy 필드 확인' |
| BR-GW4 | 단위 | features/gift-wishlist/__tests__/addWishlistItem.test.ts | '[BR-GW4] toggleReceived true/false' |
| BR-GW5 | 단위 | features/gift-wishlist/__tests__/subscribeWishlist.test.ts | '[BR-GW5] 아이템 추가 후 콜백 호출' |
| BR-GW6 | 단위 | features/gift-wishlist/__tests__/addWishlistItem.test.ts | '[BR-GW6] deleteWishlistItem 후 삭제' |

## 화면 설계 (2026-12-28 확정)

> 2026-12-28에 화면별로 확정한 설계다. **상태: 미구현.** 구현하면서 위의 화면 흐름·와이어프레임·BR과 매핑 표를 이 설계에 맞추고 이 줄의 상태를 바꾼다. 위 내용과 다르면 이 절이 앞선다. 공통 원칙·크기·데이터 변경 모음은 [화면 개편](./redesign.md)에 있다.

### 선물 위시리스트

바꿀 점:

- "받았어요"는 받은 사람이 자기 목록에서 누릅니다. 지금은 준 사람이 상대 목록에서 누르게 되어 있어 문구와 주체가 어긋납니다.
- 상대 목록에는 "찜"을 둡니다. 내가 준비하려는 것을 표시하고, 상대 화면에는 나오지 않습니다.
- 사진 한 장(선택)과 링크(선택)를 추가합니다. 줄에 썸네일(40), 링크가 있으면 "링크 있음".
- 받은 것은 아래 "받은 것" 묶음으로 내려 흐리게 둡니다.
- 상대 목록 위에 가장 가까운 기념일까지 남은 날을 한 줄로 둡니다("1주년까지 18일").
- 줄을 누르면 시트: 큰 사진, 메모 전체, 링크 열기. 내 것이면 고치기·지우기·받았어요.

상태별 모습:

| 상태 | 모습 |
| --- | --- |
| 상대 목록 비어 있음 | "지우가 아직 적은 게 없어요" |
| 내 목록 비어 있음 | "갖고 싶은 걸 적어 두면 지우가 볼 수 있어요"와 추가 버튼 |
| 내가 찜한 것 | 채워진 책갈피, "찜해 둠 · 지우에게는 안 보여요" |
| 찜한 것을 상대가 지움 | 찜도 함께 사라짐 |
| 받은 것 | 아래 묶음, 흐리게, "11월에 받음" |
| 받았어요 실패 | 원래대로 돌리고 "저장하지 못했어요" |

데이터 영향: `wishlistItems`에 사진 참조, 링크, 받은 시각을 추가하고 수정 규칙을 조정합니다. 찜은 같은 문서에 두면 상대 기기에도 데이터가 내려옵니다. 화면에서만 가리는 방식이며, 규칙으로 막으려면 찜을 사용자별 문서로 따로 둡니다.
