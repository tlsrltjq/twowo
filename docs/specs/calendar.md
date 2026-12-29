# 스펙: 캘린더와 일정

> 짝 문서: `docs/architecture.md`(calendarEvents, photos, album), `firestore.rules`, ADR-009(하루의 기준), ADR-032(사진 저장), ADR-036(사진 목록), ADR-038(시각과 알림).
> 2026-12-28에 화면별로 확정하고 같은 날 다시 만들었다. 공통 원칙과 크기는 [화면 개편](./redesign.md)에 있다.
> 화면은 `app/(tabs)/calendar.tsx`, `app/event/`, `components/calendar/`, `components/event/`, 데이터는 `core/calendar/`, `core/memory/`, `core/storage/`에 있다.

## 하는 일

두 사람이 같은 달력을 쓴다. 누가 적든 바로 양쪽에 나오고, 다녀온 날에는 사진이 붙는다. 일정은 모두 `calendarEvents` 한 곳에 있고 데이트·일정·운동 유형으로만 나뉜다.

## 화면

### 캘린더 탭

1. 머리말: 달 이름("12월", 주 보기에서는 "12.27 – 1.2"), 이번 달이 아니면 "오늘", 월·주 전환, 새 일정.
2. 유형 칩(전체·데이트·운동)과 이달 횟수, 앞뒤로 넘기기. 달력을 옆으로 밀어도 넘어간다.
3. 달력. 사진을 올린 날은 대표 사진이 칸을 채우고, 일정이 있으면 코랄 점, 오늘은 코랄 테두리, 고른 날은 채움.
4. 유형을 골랐으면 "이달 3번 · 연속 2일" 한 줄.
5. "어디 갈까" 한 줄([vote.md](./vote.md) BR-14).
6. 고른 날의 목록. 고른 날을 다시 누르거나 다른 달로 가면 그 달의 목록. 기념일은 맨 위 한 줄.

일정 줄은 유형 점, 제목, "저녁 7:00 · 장소"다. 데이트가 아니면 만든 사람의 프로필이 붙는다. 주 보기는 일요일부터 일곱 날을 세로로 둔다.

| 상태 | 모습 |
| --- | --- |
| 읽는 중 | 달력은 바로 그리고 목록 자리만 회색 막대 |
| 고른 날에 일정 없음 | "이 날은 비어 있어요"와 일정 잡기. 유형을 골랐으면 "이 날 운동은 없어요" |
| 그 달에 없음 | "이달에는 아직 없어요", 다른 달이면 "11월에는 없어요" |
| 지난 날, 사진 없음 | 줄 오른쪽에 작은 카메라. 고른 사진은 상세가 열리면서 올라간다 |
| 주 보기의 빈 날 | "비어 있어요" 한 줄. 누르면 그날의 새 일정 |
| 읽기 실패 | 목록 자리에 "불러오지 못했어요"와 다시 시도 |

### 새 일정과 고치기

폼 하나를 함께 쓴다(modal). 제목, 유형, 날짜("2일 뒤"), 시간, 장소, 메모, 알림. 저장은 오른쪽 위에만, "일정 지우기"는 고칠 때 맨 아래에만 있다.

| 상태 | 모습 |
| --- | --- |
| 처음 | 고른 날짜와 유형을 받는다. 없으면 오늘, 데이트. 투표 결과에서 오면 제목까지 채워져 있다 |
| 제목 비움 | 저장이 흐리고 눌리지 않는다 |
| 시간 없음 | "하루 종일". 넣은 시간은 x로 지운다 |
| 저장 중 | 저장 자리에 진행 표시, 입력은 잠금 |
| 저장 실패 | 닫지 않고 "저장하지 못했어요. 다시 눌러 주세요". 인터넷이 끊겨 있으면 기다리지 않고 바로 |
| 쓰다가 나감 | 바꾼 것이 있으면 "쓰던 내용을 버릴까요?". 아래로 쓸어내려도 묻는다 |
| 지난 날짜 | 이미 지난 때의 알림은 나오지 않는다 |
| 알림 권한 없음 | 고른 값은 저장하고 설정으로 가는 줄을 보여 준다 |
| 고치는 사이 지워짐 | "지우가 이 일정을 지웠어요"와 닫기 |
| 지우기 | "사진 6장도 함께 지워져요" 확인. 지우면 상세까지 닫힌다 |

### 일정 상세

대표 사진(4:3, 옆으로 넘기기, "1 / 6"), 유형, 제목, "12월 24일 목요일 · 저녁 7:00", 장소, 알림, 메모, 사진 격자, "지우가 만든 일정". 장소를 누르면 지도 앱에서 그 이름을 찾는다. 사진을 누르면 [사진 보기](./photo-viewer.md)가 열린다.

| 상태 | 모습 |
| --- | --- |
| 다가오는 일정 | 날짜 옆에 "3일 뒤", 오늘이면 코랄 "오늘". 사진이 없으면 "사진 넣기" 한 줄 |
| 지난 일정, 사진 없음 | 맨 위에 점선 자리와 "이 날 사진 남기기" |
| 지난 일정 | 메모 아래에 "처음으로 남기기". 남긴 뒤에는 "처음 한 것들에 남겼어요"([처음 한 것들](./first-moments.md) BR-FM9) |
| 올리는 중 | 고른 사진이 격자에 흐리게 먼저 나온다. 고른 순서대로 한 장씩 올린다 |
| 올리기 실패 | 그 칸에 "다시 올리기"와 치우기. 상세를 떠난 뒤면 다 끝났을 때 창으로 한 번만 알리고, "다시 올리기"를 누르면 그 일정을 열어 이어 올린다. 그 사이 일정이 지워졌으면 알리지 않는다 |
| 앨범에서 고른 것을 받지 못함(iCloud에만 있는 사진을 인터넷 없이 골랐을 때) | "사진을 가져오지 못했어요"와 할 일을 창으로 알린다. 한 장이라도 못 받으면 시스템이 하나도 주지 않는다 |
| 사진 20장 | 넣기 칸 자리에 "20장을 다 채웠어요" |
| 일정이 없음 | "지워진 일정이에요"와 뒤로 |

## 비즈니스 룰

- **BR-1**: 모든 일정은 `coupleId` 기준으로 함께 쓴다. 개인 일정은 없다. 서로의 일정을 고치고 지울 수 있다.
- **BR-2**: 유형은 `date`(데이트) / `general`(일정) / `exercise`(운동) 셋이다.
- **BR-3**: `exerciseData`를 다루는 스키마는 운동 유형에 이 값을 요구한다. 지금 화면은 이 값을 받지도 보여 주지도 않는다.
- **BR-4**: `dateData.rating`은 1~5 정수, mood는 네 단계다. BR-3처럼 스키마에만 있다.
- **BR-5**: 사진은 일정마다 20장까지. 화면과 저장 트랜잭션이 함께 검사해 두 사람이 동시에 올려도 넘지 않는다.
- **BR-6**: 큰 사진은 긴 변 1280·품질 0.7, 썸네일은 400·0.6에서 시작해 크기 상한에 맞을 때까지 줄인다. 줄인 두 변은 모두 정수로 정한다. 한 변만 정하면 iPhone에서 맨 끝에 흰 줄이 남는다.
- **BR-7**: 큰 사진·사진 정보·일정의 `photoIds`·사진 목록을 한 트랜잭션으로 쓴다. 다시 올릴 때 같은 작업 ID를 써서 두 장이 되지 않는다.
- **BR-8**: 일정을 지우면 사진 정보와 큰 사진, 사진 목록까지 한 트랜잭션으로 지운다. 이 휴대폰에 남긴 그 사진들도 지운다. 동시에 올라온 사진도 함께 정리한다. 두 사람이 같은 사진이나 같은 일정을 함께 지우면 둘 다 지운 것이 된다(ADR-047). 서버가 거부하면 모두 남긴다. 잘못된 참조와 200장 초과는 멈춘다. 예전 Storage 파일의 정리 실패만 넘어간다.
- **BR-9**: 유형 점의 색은 데이트 코랄, 운동 노랑(`accent.warm`), 일정 회색이다(`components/event/types.ts`). 달력 칸의 점은 유형과 무관하게 코랄이다.
- **BR-10**: 유형별 조회는 최근 것부터 100개까지 읽는다. 연속 기록에만 쓴다.
- **BR-11**: 하루의 기준은 기기 시간대와 무관하게 KST다(ADR-009). `date`는 고른 날의 UTC 00:00으로 저장하고, 비교는 KST `YYYY-MM-DD`로 한다. 날짜 선택기가 돌려준 값만 기기 시간대로 읽는다. 주는 일요일에 시작한다.
- **BR-12**: 저장은 화면이 닫힐 때까지 한 번만 받는다. 새 일정의 ID는 화면이 열릴 때 정해, 실패한 뒤 다시 눌러도 일정이 둘이 되지 않는다. 앞의 저장이 서버에 닿아 있었으면 적은 것만 고치고 그사이 상대가 붙인 사진은 둔다. 못 했다고 한 저장은 뒤에서 다시 해 보지 않으므로, 그사이 고쳐 새로 저장한 것을 옛 글로 덮지 않는다(ADR-047). 고칠 때는 바꾼 칸만 쓴다. 앞에서 저장하려 했던 칸은 처음 값으로 되돌렸어도 다시 쓴다(못 했다고 한 저장이 서버에는 닿았을 수 있다).
- **BR-13**: 시각은 `time`에 KST 'HH:mm'으로 따로 둔다. 없으면 하루 종일이다. 같은 날에는 하루 종일이 먼저, 그다음 이른 시각부터.
- **BR-14**: 알림은 전날과 1시간 전(시각이 있을 때만) 두 가지고 처음에는 꺼져 있다. 고른 것은 일정에 저장해 두 사람이 함께 쓰고, 예약은 기기마다 한다. 전날 알림이 울릴 시각과 이 휴대폰에서 알릴지는 휴대폰마다 고른다([lab-settings.md](./lab-settings.md) BR-ST3). 전날 시각은 처음에 저녁 9시다. 앱을 열거나 일정이 바뀔 때 앞으로의 일정 가운데 가까운 40개를 다시 맞춘다. Android는 정한 때에서 한 시간까지 늦게 울리므로, 그사이 앱을 열어도 아직 울리지 않은 것은 지우지 않는다. 상대 휴대폰에는 상대가 앱을 한 번 연 뒤에 예약된다. 알림을 누르면 앱이 꺼져 있었어도 그 일정이 열린다. 연결을 끊거나 로그아웃하면 예약을 지운다.
- **BR-15**: 대표 사진은 `coverPhotoId`다. 정하지 않았거나 지워졌으면 마지막에 올린 사진을 쓴다. 달력 칸과 상세가 같은 사진을 쓴다.
- **BR-16**: 달력 칸은 사진 → 점 → 숫자만 순서로 그린다. 화면 읽기는 "12월 28일 월요일, 오늘, 일정 1개, 사진 있음"으로 읽는다. 한 번 본 칸의 사진은 이 휴대폰에 남겨 앱을 다시 켜도 다시 받지 않는다([photo-viewer.md](./photo-viewer.md) BR-PV6와 같은 자리, 같은 한도).
- **BR-17**: 유형을 고르면 달력과 목록이 그 유형만 보여 준다. 연속은 이틀부터, 이번 달에서만 나온다. 오늘 아직 안 했으면 어제까지 센다. 앞으로 잡아 둔 일정은 세지 않는다.
- **BR-18**: 만난 날·100일 단위·N주년은 그날 목록 맨 위 한 줄로 나온다. 유형을 고른 동안의 달 목록에는 넣지 않는다.

## 알아 둘 것

| 상황 | 동작 |
|------|------|
| 사진을 올리는 중 앱 종료 | 한 장은 모두 저장되거나 하나도 저장되지 않는다. 남은 사진은 다시 골라야 한다 |
| 같은 일정을 둘이 동시에 고침 | 칸마다 나중에 저장한 값이 남는다 |
| 큰 사진(10MB 이상) | 단계적으로 줄이고, 그래도 상한을 넘으면 실패로 알린다. 줄이지 않은 원본은 올리지 않는다 |
| 인터넷이 끊긴 채 저장 | 저장하지 않고 바로 알린다. 읽어 둔 달력과 일정은 그대로 보인다 |
| 예전 앱과 함께 씀 | 예전 앱은 `time`·`reminders`·`coverPhotoId`를 모른 채 일정을 만들고 고칠 수 있다(보안 규칙이 없는 것을 허용한다) |
| 여러 날 일정(`endDate`) | 화면에서 만들 수 없다. 예전 자료는 다가오는 일정에서 끝나는 날까지 나온다 |

## API

```ts
// core/calendar
newEventId(): string
createEvent(input: CalendarEventInput, id?: string): Promise<string>  // 그 ID의 일정이 이미 있으면 적은 것만 고친다
updateEvent(id: string, patch: Partial<CalendarEventInput>): Promise<void>  // 날짜를 옮기면 사진 목록의 날짜도 옮긴다
deleteEvent(id: string): Promise<void>
setEventCover(id: string, photoId: string): Promise<void>
subscribeEvent(id, next: (event: CalendarEvent | null) => void, fail?)
subscribeEvents(coupleId, { first, last }: { first: string; last: string }, next, fail?)  // 두 날 포함, KST
subscribeEventsByType(coupleId, type, next, fail?, maxCount = 100)
subscribeUpcoming(coupleId, today, next, fail?)
getEventsOn(coupleId, ymd): Promise<CalendarEvent[]>
// core/calendar/when.ts (계산만): eventDay, eventClock, byTime, pickNext, streakUntil, coverOf, reminderMoment

// core/memory
subscribeEventPhotos(coupleId, eventId, next, fail?); inOrder(photos, event); useEventCovers(events): Record<eventId, thumb>

// core/storage
newPhotoId(): string
uploadPhoto(uri, { coupleId, eventId, currentPhotoCount, width?, height?, operationId? }): Promise<{ photoId; originalUrl; thumbUrl }>
deletePhoto(photoId): Promise<void>

// core/notifications/events.ts
planEventReminders(events, now): PlannedReminder[]
syncEventReminders(plans): Promise<void>
```

## BR ↔ 테스트 매핑

| BR | 종류 | 위치 | 테스트 |
|----|------|------|--------|
| BR-1 | 통합 | \_\_tests\_\_/integration/calendar-vote-rules.test.ts, security-rules.test.ts | 상대가 만든 일정도 고침, 남의 커플 차단 |
| BR-2 | 단위 | core/calendar/\_\_tests\_\_/schema.test.ts | '[BR-2] …' |
| BR-3 | 단위 | schema.test.ts | '[BR-3] …' |
| BR-4 | 단위 | schema.test.ts | '[BR-4] …' |
| BR-5 | 단위·통합·화면 | core/storage/\_\_tests\_\_/upload.test.ts, \_\_tests\_\_/integration/photo-recovery.test.ts, \_\_tests\_\_/app/event-detail.test.tsx | 한도, 동시에 올리기, 넣기 칸이 사라짐 |
| BR-6 | 단위 | core/photos/\_\_tests\_\_/photos.test.ts | 크기와 품질을 단계적으로 줄임, 딱 떨어지지 않는 사진도 두 변이 정수. 실제 JPEG와 EXIF 제거는 휴대폰에서 확인 |
| BR-7 | 통합·화면 | photo-recovery.test.ts, event-detail.test.tsx | 거부·장애·응답 유실 뒤 중복 없음, 그 칸에서 다시 올리기 |
| BR-8 | 단위·통합·화면 | core/calendar/\_\_tests\_\_/deleteEvent.test.ts, core/storage/\_\_tests\_\_/delete.test.ts, \_\_tests\_\_/integration/export-and-photo-delete.test.ts, at-once.test.ts, \_\_tests\_\_/app/event-form.test.tsx | 함께 지움, 거부하면 남김, 사진 수를 알림, 둘이 같은 순간에 지움 |
| BR-9 | 수동 | tasks/redesign.md | 유형 점의 색 |
| BR-10 | 단위 | core/calendar/\_\_tests\_\_/subscribeEvents.test.ts | '[BR-10] …' |
| BR-11 | 단위·화면 | core/utils/date.test.ts, subscribeEvents.test.ts, \_\_tests\_\_/app/calendar.test.tsx, event-form.test.tsx | 새벽·말일·토요일, 고른 날 그대로 저장 |
| BR-12 | 단위·화면 | core/calendar/\_\_tests\_\_/updateEvent.test.ts, core/utils/transact.test.ts, event-form.test.tsx | 두 번 눌러도, 실패한 뒤에도 하나, 다시 눌러도 상대가 붙인 사진은 그대로, 그만둔 저장이 새 글을 덮지 않음, 바꾼 칸만, 못 했다고 한 뒤 처음 값으로 되돌리기 |
| BR-13 | 단위·화면·통합 | core/calendar/\_\_tests\_\_/when.test.ts, event-form.test.tsx, event-detail.test.tsx, calendar-vote-rules.test.ts | 하루 종일, 순서, 형식이 다르면 거부 |
| BR-14 | 단위·화면·통합 | when.test.ts, core/notifications/\_\_tests\_\_/events.test.ts, event-form.test.tsx, \_\_tests\_\_/app/reminders.test.tsx, calendar-vote-rules.test.ts | 울릴 때, 바뀐 것만 다시, 늦게 울리는 Android, 권한, 꺼진 앱에서 열기 |
| BR-15 | 단위·화면·통합 | when.test.ts, event-detail.test.tsx, calendar-vote-rules.test.ts | 정한 사진, 지워졌을 때, 보기에서 바꾸기 |
| BR-16 | 단위·화면 | calendar.test.tsx, core/photos/\_\_tests\_\_/keep.test.ts | 점과 사진, 고르기와 달 목록, 다시 켜도 서버에 묻지 않음, 지운 사진은 남지 않음 |
| BR-17 | 단위·화면 | when.test.ts, calendar.test.tsx | 횟수와 연속, 유형을 고른 채 잡기 |
| BR-18 | 단위·화면 | date.test.ts, calendar.test.tsx | 기념일 계산, 목록 맨 위 |
