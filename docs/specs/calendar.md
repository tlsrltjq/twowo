# 스펙: 캘린더 + 사진 (2단계)

> 짝 문서: `tasks/stage-2.md`, `architecture.md` (calendarEvents, photos 스키마),
> `firestore.rules`, `storage.rules`.

> 현재 사진 저장은 ADR-032의 Firestore 방식이다. 아래 Storage 업로드·고아 정리 예시는 과거 설계이며 현재 구현의 보장은 아니다. 삭제의 현재 기준은 BR-8과 architecture.md를 따른다. 압축 네이티브 실행·업로드 중단 복구·동시 업로드/삭제 경합은 별도 검증이 남아 있다.

## 개요
하나의 `calendarEvents` 컬렉션에 모든 이벤트를 저장하고, **타입(date/exercise/general) 으로만 구분**한다.
캘린더 탭은 4개의 "뷰"로 전환되지만 데이터는 동일하다. 사진은 이벤트에 첨부된다.

## 사용자 스토리
- **US-1**: 커플 양쪽이 같은 월간 달력을 보고, 누가 추가하든 즉시 반영된다.
- **US-2**: 데이트 후 사진을 첨부하면 사진 뷰에서 인스타그램 격자로 모인다.
- **US-3**: 운동 뷰에서 이번 달 누적 운동 시간을 한눈에 본다.
- **US-4**: 데이트 뷰에서 분위기/평점이 기록된 데이트 타임라인을 본다.

## 화면 흐름
```
캘린더 탭 (뷰 전환 탭바: 📅 사진 🏃 💑)
  ├── 📅 월간 달력 → 날짜 탭 → 그 날 이벤트 목록 → 카드 탭 → 상세
  ├── 🖼️ 사진 그리드 → 사진 탭 → 풀스크린 → 좌우 스와이프
  ├── 🏃 운동 리스트 + 이번 달 합계
  └── 💑 데이트 타임라인 (최신순)

이벤트 작성 흐름
  [+] → 타입 선택(일정/운동/데이트) → 폼 → 사진 첨부 (카메라/라이브러리) → 저장
```

## 와이어프레임 (화면별 레이아웃)
### 캘린더 (뷰 전환, `(tabs)/calendar.tsx`)
```text
┌─ 캘린더  [📅][🖼️][🏃][💑] ──┐  ← 뷰 전환 탭바
│ 📅 월간 그리드 + 날짜 점       │  점색: date핑크/운동오렌지/일반회색
│    날짜 탭 → 그 날 이벤트 목록  │
│ 🖼️ 사진 그리드 (인스타식)      │
│ 🏃 운동 리스트 + 이번달 합계   │
│ 💑 데이트 타임라인 (최신순)    │
│ [+] FAB → 작성                │
│ 빈:EmptyState 로딩:Skeleton   │
│ Pull-to-refresh (리스트 뷰)   │
└──────────────────────────────┘
```
### 이벤트 작성/상세 (`event/new` modal · `event/[id]` push)
```text
┌─ 새 이벤트 ──────────────────┐
│ 타입: 일정/운동/데이트 (세그) │
│ 제목·날짜·장소·메모 (RHF+zod) │
│ 운동→exerciseData / 데이트→평점│
│ [사진 첨부] 카메라/라이브러리  │
│   진행률 표시(낙관 X) 최대20장 │
│ [저장] (Button pri, 스피너)   │
└──────────────────────────────┘
```
- 작성=modal, 상세=push. 동일 데이터소스라 뷰 전환 시 깜빡임 없음(BR/edge).

## 비즈니스 룰
- **BR-1**: 모든 이벤트는 `coupleId` 기준 공유. 개인 이벤트 개념 없음.
- **BR-2**: 이벤트 타입은 3개로 고정 — `date / exercise / general`. 향후 확장 시 `decisions.md`에 ADR.
- **BR-3**: 운동 이벤트는 `exerciseData` 필수 (`type === 'exercise'` 와 동시 강제).
- **BR-4**: 데이트 이벤트의 `dateData.rating` 은 1~5 정수. mood 는 4단계 enum.
- **BR-5**: 사진 첨부는 이벤트당 최대 20장. UI 가드와 저장 트랜잭션의 최신 개수 검사를 함께 적용한다. 동시 업로드도 한도를 넘기지 않는다.
- **BR-6**: 사진 원본은 긴 쪽 1280px 리사이즈 + quality 0.7. 썸네일 400px / quality 0.6.
- **BR-7**: 사진 원본 photoData·썸네일이 포함된 photos 메타·일정 photoIds를 한 트랜잭션으로 저장한다. 서버 거부·통신 장애 때 일부만 남기지 않는다. 같은 operationId 재시도는 기존 결과를 반환한다. 화면의 실패 안내에서 재시도할 때도 같은 ID를 사용한다.
- **BR-8**: 이벤트 삭제는 같은 `coupleId`·`eventId`로 찾은 photos 메타·참조된 현재 커플의 photoData·이벤트를 최신 일정 참조를 다시 읽는 하나의 트랜잭션으로 처리한다. 업로드와 동시에 실행되어도 새로 연결된 사진을 함께 정리한다. 개별 사진 삭제도 원본·메타·이벤트 photoIds 변경을 함께 처리하며 서버가 거부하면 모두 보존한다. 비정상 참조와 이벤트당 200장 초과는 중단한다. 과거 Storage 객체 정리 실패만 별도로 허용한다.
- **BR-9**: 캘린더 점 색상 — date=핑크, exercise=오렌지, general=회색. design-system 토큰 사용.
- **BR-10**: 사진 뷰 그리드 정렬은 `event.date` desc (촬영일 아님).
- **BR-11**: 하루의 기준은 기기 시간대와 무관하게 KST 다(ADR-009). 종일 일정은 고른 날의 UTC 00:00(= KST 09:00)으로 저장하고, 날짜 비교는 KST `YYYY-MM-DD` 문자열로 한다. 조회 범위는 첫날 KST 0시부터 마지막 날 KST 23:59:59.999까지다. 날짜 선택기가 돌려준 값만 기기 시간대로 읽는다.
- **BR-12**: 일정 저장은 한 번 누르면 화면이 닫힐 때까지 다시 받지 않는다. 저장에 실패했을 때만 다시 누를 수 있다.

## Edge case
| 상황 | 동작 |
|------|------|
| 사진 업로드 중 앱 종료 | 서버 트랜잭션은 전체 성공 또는 실패. 현재 화면의 재시도 ID는 앱 종료 후 보존되지 않으며 자동 재전송은 미지원 |
| 같은 이벤트를 양쪽이 동시에 수정 | Firestore last-write-wins. `updatedAt` 으로 충돌 안내 (옵션) |
| 권한 거부 (카메라/사진 라이브러리) | 그 자리에서 다시 권한 요청 안내. 앱 크래시 금지 |
| 거대한 사진 (10MB+) | 인코딩 크기를 단계적으로 줄이고 원본 base64 90만 자·썸네일 12만 자 상한을 넘으면 실패 안내 |
| 사진 압축 실패 | 저장하지 않고 실패 안내. 압축되지 않은 원본을 우회 업로드하지 않음 |
| 네트워크 오프라인에서 이벤트 추가 | Firestore 오프라인 캐시로 임시 저장, 복귀 시 자동 동기화 |
| 뷰 전환 직후 깜빡임 | 동일 데이터 소스 사용으로 캐시 재활용. 별도 로딩 X |

## API 시그니처 (TypeScript)
```ts
// core/calendar/
type EventType = 'date' | 'exercise' | 'general';
type Mood = 'great' | 'good' | 'okay' | 'bad';

interface CalendarEvent {
  id: string;
  coupleId: string;
  createdBy: string;
  type: EventType;
  title: string;
  date: Date;
  endDate?: Date;
  placeName?: string;
  placeAddress?: string;
  memo?: string;
  photoIds: string[];
  tags?: string[];
  exerciseData?: { exerciseType: string; durationMinutes: number; distanceKm?: number; memo?: string };
  dateData?: { mood?: Mood; rating?: number };
  externalId?: string;
  externalSource?: 'google' | 'notion' | null;
  createdAt: Date;
  updatedAt: Date;
}

export async function createEvent(input: Omit<CalendarEvent,'id'|'createdAt'|'updatedAt'|'photoIds'>): Promise<string>
export async function updateEvent(id: string, patch: Partial<CalendarEvent>): Promise<void>
export async function deleteEvent(id: string): Promise<void>   // photos + Storage 정리 포함
export function subscribeEvents(coupleId: string, range: { from: Date; to: Date }, cb: (events: CalendarEvent[]) => void): () => void
// 타입별 구독. maxCount=100 으로 무제한 read 방지. (coupleId+type+date DESC 복합 인덱스)
export function subscribeEventsByType(coupleId: string, type: string, cb: (events: CalendarEvent[]) => void, maxCount?: number): () => void
// 사진 탭 전용: 특정 날짜 이후 전체 타입 구독. (coupleId+date DESC 인덱스, 3종 병렬 구독 대체)
export function subscribeEventsSince(coupleId: string, since: Date, cb: (events: CalendarEvent[]) => void): () => void

// core/memory/ — 탭 전환 lazy 구독 훅 (coupleId=null 시 즉시 해제)
export function useCalendarEventsByType(coupleId: string | null, type: string): { events: CalendarEvent[]; loading: boolean }
export function usePhotoEvents(coupleId: string | null): { events: CalendarEvent[]; loading: boolean }  // 최근 2년, photoIds 있는 것만

// core/storage/
export async function uploadPhoto(
  localUri: string,
  ctx: { coupleId: string; eventId: string; currentPhotoCount: number; width?: number; height?: number; operationId?: string }
): Promise<{ photoId: string; originalUrl: string; thumbUrl: string }>
export async function deletePhoto(photoId: string): Promise<void>   // 메타 + 원본(photoData) 모두 삭제
```

## Firestore 사진 쓰기 패턴

`core/storage/upload.ts`에서 먼저 인코딩한 뒤, 트랜잭션 안에서 일정과 기존 작업 ID를 읽는다. 기존 성공 결과가 없으면 현재 개수를 검사하고 원본·메타·일정 참조를 함께 쓴다. 삭제도 같은 일정 문서의 충돌을 감지한다. 과거 Storage 자료의 정리는 최선 시도이며 현재 무료 운영에서는 실패할 수 있다.

## 다른 기능과의 연계
- **홈 화면 (4단계)**: 다가오는 일정 = `subscribeEvents` 의 오늘부터 7일 범위, 상위 3개.
- **3a (둘다좋아) 매칭 성공**: 결과를 `general` 이벤트로 자동 추가하는 옵션 (UI 선택지).
- **6단계 (커플 해제 30일 후)**: Scheduled Function 이 `couples/{coupleId}/` Storage 폴더를 통째 삭제.

## 테스트 (Jest)
- `deleteEvent`: 사진 3장 첨부된 이벤트 삭제 → photos 문서 3개 + Storage 객체 6개 모두 사라지는지 (에뮬레이터).
- `uploadPhoto`: 리사이즈/압축 결과 크기 한계, 썸네일 비율, MIME 검증.

## BR ↔ 테스트 매핑
| BR | 종류 | 위치 | 테스트 이름 |
|----|------|------|-------------|
| BR-1 | 통합 | __tests__/integration/calendar-share.test.ts | '[BR-1] 양쪽 coupleId 기준 동일 목록 구독' |
| BR-2 | 단위 | core/calendar/schema.test.ts | '[BR-2] type enum 3개 외 거부' |
| BR-3 | 단위 | core/calendar/schema.test.ts | '[BR-3] exercise 일 때 exerciseData 필수' |
| BR-4 | 단위 | core/calendar/schema.test.ts | '[BR-4] rating 1~5 정수, 그 외 거부' |
| BR-5 | 단위·통합 | core/storage/__tests__/upload.test.ts / __tests__/integration/photo-recovery.test.ts | 20장 한도·19장에서 두 동시 업로드 |
| BR-6 | 단위 | core/photos/__tests__/photos.test.ts | 크기·품질 인자와 단계별 축소 확인. 실제 JPEG·EXIF는 네이티브 미검증 |
| BR-7 | 통합·화면 | __tests__/integration/photo-recovery.test.ts / app/event/__tests__/EventDetail.test.tsx | 저장 거부·통신 장애·응답 유실 후 중복 없는 재시도 |
| BR-8 | 단위·통합 | core/calendar/__tests__/deleteEvent.test.ts / core/storage/__tests__/delete.test.ts / __tests__/integration/export-and-photo-delete.test.ts | 사진·이벤트 삭제와 서버 거부 시 원본·메타 보존 |
| BR-9 | 수동 | qa-checklist | 캘린더 점 색상이 design-system 토큰과 일치 |
| BR-10 | 단위 | core/calendar/__tests__/subscribeEvents.test.ts | '[BR-10] 사진 뷰 정렬 = event.date desc' ✅ |
| BR-11 | 단위·화면 | core/utils/date.test.ts / __tests__/app/regression-calendar-dates.test.tsx / __tests__/app/regression-event-form-dates.test.tsx | '[regression] 하루의 기준은 KST', '[regression] 캘린더 조회 범위', '[regression] 새 일정 날짜' ✅ |
| BR-12 | 화면 | __tests__/app/regression-event-form-dates.test.tsx | '저장한 뒤 화면이 닫히기 전에 다시 눌러도 한 번만 저장한다' ✅ |

## 화면 설계 (2026-12-28 확정)

> 2026-12-28에 화면별로 확정한 설계다. **상태: 미구현.** 구현하면서 위의 화면 흐름·와이어프레임·BR과 매핑 표를 이 설계에 맞추고 이 줄의 상태를 바꾼다. 위 내용과 다르면 이 절이 앞선다. 공통 원칙·크기·데이터 변경 모음은 [화면 개편](./redesign.md)에 있다.

### 캘린더 탭

- 머리말: "12월"(22), 월·주 전환, 추가 버튼.
- 사진을 올린 날은 날짜 칸에 그 사진이 들어갑니다. 오늘은 코랄 테두리, 일정이 있으면 코랄 점.
- 선택한 날짜 아래에 일정 목록. 일정에 시간을 적습니다.
- 진행 중인 장소 투표가 한 줄로 붙고, 내 차례일 때만 코랄.

### 캘린더 탭 세부

바꿀 점:

- 보기를 달력 하나로 접습니다. 월·주 전환만 남깁니다.
- 운동·데이트 보기는 달력 위의 칩(전체·데이트·운동)이 대신합니다. 칩을 고르면 달력과 목록이 그 유형만 보여 주고, 칩에 이달 횟수가 붙습니다.
- 칩을 고른 동안에는 달력 아래에 "이달 9번 · 연속 3일" 한 줄이 나옵니다. 전체·최고 연속 숫자는 뺍니다.
- 사진 보기는 우리 탭의 사진 묶음으로 옮깁니다.
- 사진을 올린 날은 날짜 칸이 그 사진으로 채워집니다. 오늘은 코랄 테두리, 고른 날은 채움.
- 일정 줄: 유형 점, 제목, "저녁 7:00 · 장소". 시간이 없으면 "하루 종일". 데이트가 아닌 일정에는 만든 사람 프로필.
- 진행 중인 장소 투표가 달력과 목록 사이에 한 줄로 나옵니다. 내 차례일 때만 코랄.
- +는 고른 날짜를 새 일정에 넘깁니다.
- 기념일(만난 날, N주년, N00일)은 날짜 칸 아래 작은 글자 대신 그날의 목록 맨 위 한 줄로 둡니다. 지금 글자 크기는 8입니다.

상태별 모습:

| 상태 | 모습 |
| --- | --- |
| 읽는 중 | 달력은 바로 그리고, 점과 목록 자리만 회색 막대 |
| 고른 날에 일정 없음 | "이 날은 비어 있어요"와 일정 잡기 |
| 지난 날, 사진 없음 | 일정 줄 오른쪽에 작은 카메라. 누르면 사진 올리기 |
| 칩을 고름, 이달 기록 없음 | "이달에는 아직 없어요" |
| 투표 진행 중(상대 차례) | 회색 한 줄 "어디 갈까 · 지우를 기다리는 중" |
| 주 보기 | 일곱 날을 세로로, 오늘에 코랄 표시. 빈 날은 한 줄로 줄임 |
| 읽기 실패 | 목록 자리에 "불러오지 못했어요"와 다시 시도 |

### 일정 공통

- 일정 유형 3종(일정·데이트·운동)은 그대로 둡니다. 칩 순서만 데이트·일정·운동으로 바꿉니다.
- 날짜 저장 방식은 결함 2·10을 고칠 때 함께 정합니다. 화면 설계는 "기기에서 고른 날짜가 그대로 저장된다"를 전제로 합니다.
- 스키마에만 있고 화면이 없는 필드(`exerciseData`, `dateData`, `tags`, `placeAddress`)는 이번 개편에서 다루지 않습니다.
- 삭제 버튼은 수정 화면 맨 아래에만 둡니다. 지금은 상세 머리말에 수정과 삭제가 붙어 있습니다.

### 새 일정과 일정 수정

바꿀 점:

- 제목을 맨 위 큰 입력(20)으로 두고 열리자마자 커서를 둡니다.
- 캘린더에서 고른 날짜를 기본값으로 받습니다. 날짜 줄 오른쪽에 "3일 뒤"처럼 남은 날을 보여 줍니다.
- 시간 줄을 추가합니다. 비워 두면 하루 종일입니다. 넣은 시간은 x로 지웁니다.
- "전날 저녁 9시에 알림" 스위치를 둡니다. 시간이 있는 일정은 "1시간 전"도 고를 수 있습니다.
- 저장은 오른쪽 위 하나만 둡니다. 제목이 비면 흐리게 둡니다.
- 운동 안내 상자를 없앱니다.
- 추가와 수정은 같은 폼 하나를 씁니다. 수정일 때만 맨 아래에 "일정 지우기"가 나옵니다.
- 투표 결과에서 넘어오면 제목과 유형(데이트)이 채워져 있습니다.

상태별 모습:

| 상태 | 모습 |
| --- | --- |
| 제목 비움 | 저장이 흐리고 눌리지 않음. 빨간 오류 글은 쓰지 않습니다 |
| 저장 중 | 저장 자리에 진행 표시, 입력은 잠금 |
| 저장 실패 | 화면을 닫지 않고 "저장하지 못했어요. 다시 눌러 주세요" |
| 쓰다가 취소 | 입력한 것이 있으면 "쓰던 내용을 버릴까요?" 확인 |
| 수정 중 일정이 지워짐 | "지우가 이 일정을 지웠어요"와 닫기 |
| 지우기 | "사진 6장도 함께 지워져요" 확인. 사진이 없으면 사진 문구를 뺍니다 |

데이터 영향: `calendarEvents`에 시간 유무를 나타내는 필드와 알림 설정 필드를 추가합니다. 알림은 원격 푸시가 동작하지 않으므로 기기 로컬 알림으로 예약합니다(`core/notifications`에 컨디션용 예약 코드가 있음). 상대 기기에서는 일정이 만들어진 뒤 앱을 한 번 열어야 예약됩니다.

### 일정 상세

바꿀 점:

- 사진이 있으면 대표 사진을 맨 위에 크게(4:3) 둡니다. 좌우로 넘기고, 누르면 사진 보기로 갑니다.
- 그 아래 유형(색 점과 이름), 제목(20), "12월 24일 목요일 · 저녁 7:00".
- 장소를 누르면 지도 앱에서 그 이름으로 검색합니다.
- 사진을 한 번에 여러 장 고릅니다(남은 수만큼). 카메라로도 찍습니다.
- 올리는 사진은 격자에 흐리게 먼저 나오고 "올리는 중"을 표시합니다.
- 맨 아래에 "지우가 만든 일정"을 작게 둡니다.
- 머리말에는 뒤로와 수정만 둡니다.

상태별 모습:

| 상태 | 모습 |
| --- | --- |
| 다가오는 일정, 사진 없음 | 사진 자리 없이 제목부터. 날짜 옆에 "3일 뒤" |
| 오늘 일정 | 날짜 옆에 "오늘"(코랄) |
| 지난 일정, 사진 없음 | 맨 위에 점선 자리와 "이 날 사진 남기기" |
| 지난 일정, 사진 있음 | 대표 사진과 "1 / 6" |
| 사진 20장 | 추가 버튼 자리에 "20장을 다 채웠어요" |
| 올리기 실패 | 그 칸에 "다시 올리기"와 치우기 |
| 일정을 찾지 못함 | "지워진 일정이에요"와 뒤로 버튼 |

데이터 영향: `photos`에 올린 사람 필드를 추가합니다. 대표 사진은 `calendarEvents`에 사진 id 하나를 저장하고, 없으면 지금처럼 마지막 사진을 씁니다. 캘린더 날짜 칸과 사진 뷰 카드도 같은 대표 사진을 씁니다.
