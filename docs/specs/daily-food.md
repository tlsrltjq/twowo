# 스펙: 오늘 뭐 먹었어 (daily-food)

> 짝 문서: `architecture.md` (foodLogs), `firestore.rules`, `feature-registry/registry.ts`.

## 개요
오늘 먹은 것을 텍스트/이모지로 기록하고 상대방과 공유하는 기능.
"뭐 먹었어?" 질문 없이 서로의 하루 식사를 자연스럽게 공유한다.

## 사용자 스토리
- **US-1**: 점심을 먹고 나서 오늘 뭐 먹었는지 간단히 기록한다.
- **US-2**: 저녁에 상대방이 오늘 뭐 먹었는지 확인한다.
- **US-3**: 하루에 여러 번 기록 가능 (아침/점심/저녁/간식).

## 화면 흐름
```
[사이드바/실험실] → [DailyFoodScreen]
  ├── 오늘 날짜 헤더
  ├── 상대방 오늘 기록 목록 (실시간)
  ├── 내 오늘 기록 목록 (실시간) + 추가 버튼
  └── 모달: 식사 타입(아침/점심/저녁/간식) + 메뉴 이름 입력 → 저장
```

## 와이어프레임
### DailyFoodScreen
```
┌─ 오늘 뭐 먹었어? ────────────────┐
│ [← 뒤로]    2026년 6월 10일     │
│ ─ 상대방 ──────────────────      │
│ [점심] 비빔밥 🍚       12:30    │
│ [간식] 아이스크림 🍦   15:10    │
│ 빈: EmptyState("아직 기록 없어요") │
│                                  │
│ ─ 나 ─────────────────────       │
│ [아침] 토스트 🍞       08:15    │
│ 빈: EmptyState + [오늘 뭐 먹었어?]│
│                                  │
│                           [＋]   │
└──────────────────────────────────┘
```
### 입력 모달
```
┌─ 뭐 먹었어? ─────────────────────┐
│ [아침][점심][저녁][간식] ← 탭    │
│ TextInput "메뉴 이름"             │
│           [취소] [기록하기]       │
└──────────────────────────────────┘
```
- 메뉴 이름 최대 50자
- 타입 선택 기본값: 현재 시간에 따라 자동 (6~10시→아침, 11~14→점심, 17~20→저녁, 나머지→간식)

## 비즈니스 룰
- **BR-DF1**: 식사 이름 1~50자. 공백만 금지.
- **BR-DF2**: 타입은 `breakfast | lunch | dinner | snack` 중 하나.
- **BR-DF3**: 오늘(KST) 기록만 표시. 어제 기록은 보이지 않음.
- **BR-DF4**: 실시간 구독 — 상대가 추가하면 즉시 표시.
- **BR-DF5**: 기록 삭제 가능 (내 기록만).
- **BR-DF6**: 지난 기록은 최신 날짜부터 읽는다. 얼마나 오래 쌓였든 최근 기록이 빠지지 않는다.

## Edge case
| 상황 | 동작 |
|------|------|
| 자정 직후 타임존 경계 | KST 기준 date 필드로 오늘/어제 구분 |
| 50자 초과 | TextInput maxLength + 버튼 비활성화 |
| 삭제 확인 | Alert 1단 확인 후 삭제 |

## API 시그니처
```ts
// features/daily-food/index.ts

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface FoodLog {
  id: string;
  coupleId: string;
  userId: string;
  date: string;       // YYYY-MM-DD KST
  mealType: MealType;
  name: string;
  loggedAt: Date;
}

export async function logFood(
  coupleId: string,
  userId: string,
  mealType: MealType,
  name: string,
): Promise<void>

export async function deleteFood(id: string): Promise<void>

export function subscribeTodayFood(
  coupleId: string,
  cb: (logs: FoodLog[]) => void,
): () => void
```

## Firestore 쓰기 패턴
```ts
// auto-ID addDoc
await addDoc(collection(db, 'foodLogs'), {
  coupleId, userId, date, mealType, name: name.trim(),
  loggedAt: serverTimestamp(),
});
```

## 데이터 모델
### foodLogs
```
id: string          // auto-ID
coupleId: string
userId: string
date: string        // YYYY-MM-DD KST
mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack'
name: string        // max 50자
loggedAt: Timestamp // 정렬 기준
```

## 보안 규칙
```
match /foodLogs/{docId} {
  allow read:   if isMyCouple(resource.data.coupleId);
  allow create: if isMyCouple(request.resource.data.coupleId)
                && request.resource.data.userId == request.auth.uid
                && request.resource.data.name.size() <= 50;
  allow update: if false;
  allow delete: if resource.data.userId == request.auth.uid;
}
```

## 다른 기능과의 연계
- **실험실 탭**: `status: 'experimental'`, 사이드바 진입

## 테스트
- **단위**: `features/daily-food/__tests__/logFood.test.ts` — BR-DF1(길이), BR-DF2(타입)
- **단위**: `features/daily-food/__tests__/subscribeTodayFood.test.ts` — BR-DF3(오늘만), BR-DF4(실시간)

## BR ↔ 테스트 매핑
| BR | 종류 | 위치 | 테스트 이름 |
|----|------|------|-------------|
| BR-DF1 | 단위 | features/daily-food/__tests__/logFood.test.ts | '[BR-DF1] 51자 reject / 공백 reject' |
| BR-DF2 | 단위 | features/daily-food/__tests__/logFood.test.ts | '[BR-DF2] 유효 mealType만 허용' |
| BR-DF3 | 단위 | features/daily-food/__tests__/subscribeTodayFood.test.ts | '[BR-DF3] 어제 로그는 null' |
| BR-DF4 | 단위 | features/daily-food/__tests__/subscribeTodayFood.test.ts | '[BR-DF4] 새 로그 추가 후 콜백 호출' |
| BR-DF5 | 단위 | features/daily-food/__tests__/logFood.test.ts | '[BR-DF5] deleteFood 호출 후 문서 삭제' |
| BR-DF6 | 통합 | __tests__/integration/regression-history-order.test.ts | '[regression] [BR-DF6] 지난 밥 기록은 어제부터 30일이 두 사람 모두 빠짐없이 나온다' |

## 2026-11-15 사진 정합성 보강

식사 사진 생성·교체는 원본 저장, 식사 기록 변경, 이전 원본 삭제를 한 트랜잭션으로 처리한다. 동시 교체 뒤에는 최종 사진만 남는다. 삭제도 식사와 원본을 함께 처리하고 실패를 화면에 알린다. 다른 커플을 가리키는 참조는 삭제 전에 거부한다. 서버의 실제 규칙은 `firestore.rules`가 기준이며 위 이전 예시의 단순 작성자 삭제 규칙은 사용하지 않는다.

| BR | 종류 | 위치 | 검증 |
|---|---|---|---|
| BR-DF5 | 통합 | __tests__/integration/photo-recovery.test.ts | 동시 교체·삭제 원자성·잘못된 참조 거부·해제 후 삭제 차단 |

## 화면 설계 (2026-12-28 확정)

> 2026-12-28에 화면별로 확정한 설계다. **상태: 미구현.** 구현하면서 위의 화면 흐름·와이어프레임·BR과 매핑 표를 이 설계에 맞추고 이 줄의 상태를 바꾼다. 위 내용과 다르면 이 절이 앞선다. 공통 원칙·크기·데이터 변경 모음은 [화면 개편](./redesign.md)에 있다.

### 오늘의 밥

바꿀 점:

- 끼니를 행으로, 사람을 열로 둡니다. 같은 끼니에 둘이 뭘 먹었는지 나란히 보입니다. 칸은 4:3.
- 지금 시간대의 끼니 행을 코랄로 표시하고, 내 칸에 카메라 아이콘과 "찍기"를 둡니다.
- 내 빈 칸을 누르면 카메라가 바로 열립니다. 앨범은 카메라 화면 안의 버튼으로 갑니다.
- 오늘 탭의 "오늘의 밥 찍기"를 누르면 이 화면을 거치지 않고 카메라가 바로 열립니다.
- 사진을 누르면 전체 화면 보기. 좌우로 그날 사진을 넘깁니다. 내 사진이면 여기서 다시 찍기·삭제.
- 상대 사진에 하트를 남길 수 있습니다.
- 지난 기록은 별도 모드를 없애고 위쪽 날짜 줄(오늘·어제·요일)로 이동합니다. 지난 날은 보기만 됩니다.
- 길게 눌러 삭제하는 숨은 동작을 없앱니다.

상태별 모습:

| 상태 | 모습 |
| --- | --- |
| 상대 빈 칸 | 점선 칸에 "아직". "없음"은 쓰지 않습니다 |
| 내 빈 칸(지금 끼니) | 코랄 점선, 카메라 아이콘, "찍기" |
| 내 빈 칸(다른 끼니) | 회색 점선, + 아이콘 |
| 올리는 중 | 방금 찍은 사진을 흐리게 먼저 보여 주고 가운데 진행 표시 |
| 올리기 실패 | 사진 위에 "다시 올리기". 치우는 버튼도 둡니다 |
| 카메라 권한 거부 | "설정에서 카메라를 허용해 주세요"와 설정 열기 버튼 |
| 지난 날에 둘 다 없음 | "이 날은 기록이 없어요" |

데이터 영향: 하트는 `foodLogs`에 필드 추가. 날짜 줄 조회는 날짜별 쿼리로 바꿔 260건 제한을 없앱니다.
