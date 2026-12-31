# 시스템 구조

## 앱 구조 원칙
- **Core는 단단하게**: User, Couple, CalendarEvent, Photo, FeatureSetting만
- **Feature는 가볍게**: 각 기능은 자기 데이터만, Core 의존만 허용
- **Feature Registry**: 모든 실험 기능은 registry에 등록 후 status로 관리

## 상태 관리 (Zustand) 위치 규칙
- **공유 store**(여러 화면이 같은 상태를 참조): `core/stores/{도메인}.store.ts`
  - 지금 있는 것: `auth.store.ts`(계정과 연결의 상태. 들어갈 수 있는 화면을 정한다, ADR-042), `device.store.ts`(포인트 색·화면 모드·알림처럼 이 휴대폰에만 두는 설정)
- **단일 화면 전용 상태**: 그 화면이 속한 폴더 안 `store.ts` 로 둠 (예: `app/(tabs)/calendar/store.ts`)
- **feature 내부 상태**: `features/{기능}/store.ts` — 다른 feature 가 import 하면 안 됨 (CLAUDE.md 규칙)
- **feature 끼리 데이터를 공유해야 한다면** 반드시 `core/stores/` 또는 `core/{도메인}/` 을 통해서. 직접 import 금지.
- 오늘·우리 탭 같은 합산 화면은 `components/`에 두고 각 feature 의 구독·요약 함수만 부른다. store 는 core 의 것을 쓴다.


## Feature 상태 흐름
```
experimental → active (재밌으면 승격)
experimental → hidden (재미없으면 숨김, 코드 유지)
hidden → deprecated (완전 제거 예정)
```

## Firebase Firestore 컬렉션

### couples
```
id: string
memberIds: string[1..2]   // 생성 직후 [userId1], 초대 완료 후 [userId1, userId2]
createdAt: Timestamp       // 커플 연결(문서 생성) 시각
anniversaryDate?: Timestamp // 사귄 날 (profile-cover BR-AN1). 없으면 createdAt 부터 센다

// 연결 끊기 (lab-settings BR-D1~D4)
status: 'active' | 'disconnected'  // 기본값: 'active'
disconnectedAt?: Timestamp          // 끊은 시각. 끊겼을 때만 있다
disconnectedBy?: string             // 끊은 사람. 이 사람만 조건부로 되돌릴 수 있다 (ADR-040)
// 끊긴 커플의 기록은 두 사람 모두 볼 수 없고, 스스로 지워지지 않는다

coverPhoto?: { ref, thumb, by, at } | null // 오늘 탭 맨 위 사진. ref=photoData 참조, thumb=data URL(12만 자 이하), by=건 사람
pinnedMessageId?: string | null     // 채팅 위에 고정한 메시지 하나 (chat BR-13). 두 사람 모두 바꾼다
```
> 초대 코드는 `couples` 안에 두지 않고 별도 `invitations` 컬렉션으로 분리 (ADR-007).
> 이유: Security Rules에서 멤버가 아닌 사용자에게 couples 컬렉션 list 권한을 줄 수 없기 때문.

### invitations
```
id: string                // = 6자리 inviteCode (문서 ID 자체가 코드)
coupleId: string          // 어떤 커플의 초대인지
createdBy: string         // 발급한 userId
createdAt: Timestamp
expiresAt: Timestamp      // TTL (권장 24시간). 지나면 Firestore 가 지운다(`firestore.indexes.json` 의 `fieldOverrides`)
```
> join 흐름: 상대방이 코드 입력 → `invitations/{code}` get 으로 coupleId 획득 →
> 트랜잭션으로 멤버 추가 + 가입자 coupleId 설정 + 초대 usedBy 표시. 서버가 발급자의 현재 유효한 초대를 검증하고, 사용된 초대 삭제는 커밋 후 수행한다.

### users
```
id: string
coupleId: string | null   // 이어진 커플. 끊긴 뒤에도 새 연결을 시작할 때까지 그대로 가리킨다(되돌리기에 쓴다, ADR-040). create 시 반드시 null (rules 강제)
displayName: string        // 이름의 기준. 로그인은 비어 있을 때만 채운다
photo?: string | null      // 프로필 사진 data URL(긴 변 400, 13만 자 이하). 커플이 되기 전에도 고르므로 photoData 를 쓰지 않는다
activeInviteCode?: string // 현재 유효한 초대 코드 (재발급·서버 합류 검증용)
accessDisabled?: boolean // 관리자 전용. true이면 기존 토큰의 Firestore·Storage 접근 차단
deletionRequestedAt?: Timestamp // 탈퇴 표식: 이 값이 있으면 id/coupleId:null/요청시각만 남고, 내 것을 지우는 일 말고는 막힌다 (ADR-041)
```
> `expoPushToken`은 `userTokens` 컬렉션으로 분리 (ADR-022). `users/{uid}` 는 파트너가 읽을 수 있으므로 token 은 포함하지 않는다.

### userTokens
```
expoPushToken: string     // Expo Push token. 본인(isMe)만 read/write 가능
uid: string
updatedAt: Timestamp
```
> 2026-12-29부터 앱은 토큰을 만들거나 저장하지 않는다. 원격 푸시를 만들 때 다시 쓴다(notifications.md BR-N3). 예전에 저장한 것은 계정을 지울 때 지운다.

### calendarEvents
```
id: string
coupleId: string          // 커플 공유 기준
createdBy: string         // 작성자 userId
type: 'date' | 'exercise' | 'general'  // 이벤트 타입

// 공통 필드
title: string
date: Timestamp           // 고른 날의 UTC 00:00. 하루의 기준은 KST (calendar BR-11)
time?: string | null      // KST 'HH:mm'. 없으면 하루 종일 (ADR-038)
reminders?: ('dayBefore' | 'hourBefore')[]  // 전날(시각은 휴대폰마다 고름), 1시간 전. 예약은 휴대폰마다 한다
coverPhotoId?: string | null  // 대표 사진. 없거나 지워졌으면 마지막에 올린 사진
endDate?: Timestamp       // 여러 날 일정. 지금 화면에서는 만들지 않는다
placeName?: string
placeAddress?: string     // 나중에 지도 연동 대비
memo?: string
photoIds: string[]        // 썸네일 포함 사진 목록
tags?: string[]           // 자유 태그 (향후 필터용)

// 운동 이벤트 전용 (type === 'exercise'일 때만)
exerciseData?: {
  exerciseType: string    // 'running' | 'cycling' | 'hiking' | 'gym' | 기타
  durationMinutes: number
  distanceKm?: number
  memo?: string
}

// 데이트 이벤트 전용 (type === 'date'일 때만)
dateData?: {
  mood?: 'great' | 'good' | 'okay' | 'bad'  // 그날 분위기
  rating?: number         // 1~5점
}

// 확장 예비 필드 (향후 구글/노션 연동 대비)
externalId?: string       // 외부 캘린더 이벤트 ID
externalSource?: string   // 'google' | 'notion' | null

createdAt: Timestamp
updatedAt: Timestamp
```

### photos
```
id: string
eventId: string
coupleId: string
originalUrl: string       // 큰 이미지 참조 'fsphoto:{coupleId}/{photoId}' (ADR-032). 예전 데이터는 Storage URL
thumbUrl: string          // 썸네일 data URL 'data:image/jpeg;base64,…' (≈400px, 리스트 표시용)
storagePath?: string      // (구) Storage 원본 경로 — ADR-032 이전 데이터에만 존재
thumbnailPath?: string    // (구) Storage 썸네일 경로
width: number             // 원본 가로 px (compress 후 실측)
height: number            // 원본 세로 px
uploadedBy?: string       // 올린 사람 uid. 2026-12-28 이전 사진에는 없다(둘 다 지울 수 있다)
createdAt: Timestamp
```

### couples/{coupleId}/photoData (서브컬렉션, ADR-032)
```
data: string              // base64 JPEG (data URL 접두어 없음, 90만 자 이하)
width: number
height: number
createdBy: string         // 올린 사람 uid
createdAt: Timestamp
```
> 큰 이미지 한 장 = 문서 하나. 다른 문서는 'fsphoto:{coupleId}/{photoId}' 참조로 가리킨다.
> 일정 사진 원본, 채팅 이미지, 오늘의 밥 사진이 여기 저장된다. 썸네일은 부모 문서에 data URL 로 직접 저장.
> Security Rule: get/create/delete 는 isMyCouple(coupleId), create 는 createdBy == 본인, update·list 금지.

### couples/{coupleId}/album (서브컬렉션, ADR-036)
```
id: string                // 일정 사진은 photos 문서 ID, 그 밖은 photoData 문서 ID
date: string              // 사진이 속한 날 YYYY-MM-DD (KST)
source: 'event' | 'food' | 'first' | 'bingo'
sourceId: string          // 사진이 붙은 문서 ID
ref: string               // 큰 사진 참조 'fsphoto:…'. 옛 사진은 http 주소일 수 있다
thumb: string | null      // 썸네일 data URL (부모 문서의 것과 같은 값)
by: string | null         // 올린 사람. 옛 일정 사진은 모를 수 있다
createdAt: Timestamp
```
> 우리 탭의 사진 묶음과 "작년 오늘"이 이것만 읽는다. 원본과 같은 트랜잭션에서 쓰고 지우며, 고칠 수 있는 것은 `date`뿐이다.
> 이 목록이 생기기 전의 사진은 `core/album/backfill.ts`가 기기마다 한 번 채운다.

### featureSettings
```
coupleId: string
featureId: string
enabled: boolean          // 문서가 없으면 켜진 것으로 본다 (ADR-037)
```

### couples/{coupleId}/messages (서브컬렉션)
```
id: string                // 보내기 전에 앱이 정한다. 다시 보내도 같은 ID 라 둘이 되지 않는다 (ADR-043)
senderId: string          // 작성자 userId
text: string              // 메시지 본문 (1~1000자). 사진 메시지는 빈 문자열
imageUrl?: string         // 사진 참조 'fsphoto:{coupleId}/{photoId}' (ADR-032)
thumb?: string            // 대화에 그리는 작은 사진 data URL (13만 자 이하). 2026-12-29 앞의 사진에는 없다
reactions?: { [uid]: string } // 사람마다 하나. 지금은 '❤️'만 쓴다. 거두면 자기 칸을 지운다
createdAt: Timestamp
```
> 서브컬렉션으로 coupleId를 부모에서 상속. 최신 50개는 onSnapshot, 그 앞은 50개씩 조회.
> Security Rule: 만들기는 isMyCouple(coupleId) + senderId == 본인 uid + reactions 없음. 고치기는 reactions 의 자기 칸만. 지우기는 계정을 지우는 사람이 자기 것만.

### couples/{coupleId}/readStates (서브컬렉션)
```
id: string                // = 읽은 사람 uid
chatReadAt: Timestamp     // 마지막으로 읽은 상대 메시지의 createdAt
```
> 안 읽은 수와 읽음 표시에 쓴다. 두 사람이 읽고 본인만 쓴다(지금보다 늦은 시각은 거부). `couples` 문서에 두지 않은 것은
> 읽을 때마다 커플 문서를 구독하는 모든 화면이 다시 그려지고, 커플 문서의 수정 규칙을 넓혀야 하기 때문이다.

## 사진 업로드 전략 (ADR-032: Firestore 저장)
- **라이브러리 선택** (expo-image-picker): 선택 후 expo-image-manipulator 로 압축하며 `base64: true` 로 바로 인코딩
  - 큰 이미지: 긴 변 1280px 이하, 품질 0.7 → base64 90만 자를 넘으면 품질·크기를 단계적으로 낮춤 (`core/photos`)
  - 썸네일: 긴 변 400px, 품질 0.6 → 부모 문서(`photos.thumbUrl`)에 data URL 로 직접 저장
- **EXIF(GPS 등) 제거 필수**(1차 MVP, ADR-018): manipulateAsync JPEG 재인코딩 시 자동 제거.
- 큰 이미지는 `couples/{coupleId}/photoData/{photoId}` 에 저장하고 참조 `fsphoto:{coupleId}/{photoId}` 를 필드에 둔다.
- 화면은 `core/photos` 의 `PhotoImage`(참조·data URL·http URL 모두 처리)로 그린다.

### 사진/이벤트 삭제 시 정리 규칙
- **개별 사진 삭제 시**: `photos` 문서 + 같은 커플의 참조된 `photoData` 문서 삭제 + 이벤트의 `photoIds` 배열 제거를 하나의 쓰기 묶음으로 처리한다. 서버가 하나라도 거부하면 모두 보존한다.
- **이벤트 삭제 시**: `coupleId`와 `eventId`로 조회한 `photos` 문서와 그 `photoData`, 이벤트를 하나의 쓰기 묶음으로 삭제한다. 비정상적인 200장 초과는 실패 처리한다. 조회와 삭제 사이에 다른 기기가 업로드하는 경합은 별도 후속 검증 대상이다.
- (구) Storage 객체 삭제는 ADR-032 이전 데이터에만 시도하며 실패해도 무시한다(결제 계정 종료로 접근 불가).
- **연결을 끊었을 때**: 지우지 않는다. 자동 정리도 없다.
- **계정을 지울 때**: 내가 올린 사진의 원본·목록·앨범 줄을 지운다. 상대가 적은 처음 한 것들에 붙인 사진은 자리만 비운다 (ADR-041).

### 수동 내보내기 형식 (v1)
- 설정의 기록 내보내기에서 현재 커플의 공유 기록을 JSON으로 내보낸다. 서버 컬렉션 추가 없음. 상세 동작은 [수동 내보내기 스펙](specs/record-export.md).
- `format: twowo-couple-export`, `version: 1`, ISO UTC `exportedAt`, `coupleId`, 제한된 `couple` 정보, 컬렉션별 `records`, 참조별 `photoData`, `missingPhotos`, `externalPhotos`를 담는다.
- users/userTokens/invitations/Auth는 제외. 외부 사진 파일·참조 없는 고아 원본은 제외한다. 현재 파일은 암호화·자동 복원·동일 시점 스냅샷을 제공하지 않는다.


## 이 휴대폰에만 남기는 것

`/`로 끝나는 것은 캐시 폴더의 파일이고 나머지는 AsyncStorage다. 둘 다 앱만 읽을 수 있다. 휴대폰이 서버의 답을 통째로 적어 두는 기능은 둘 다 꺼 두었다(안드로이드의 `http-cache/`는 `plugins/withAndroidNoHttpCache.js`, iPhone의 `Cache.db`와 `fsCachedData/`는 `plugins/withIosNoHttpCache.js`).

| 이름 | 내용 | 지우는 때 |
|----|------|----------|
| `last-couple:{uid}` | 마지막으로 확인한 연결. 인터넷 없이 켤 때 쓴다 (auth-couple BR-12) | 연결이 끊기거나 계정을 지울 때 |
| `members:{uid}` | 두 사람의 이름·사진·사귄 날·작은 커버. 켜자마자 그린다 (profile-cover BR-CV3) | 계정을 지울 때 |
| `photos/{uid}_{coupleId}/` | 한 번 본 큰 사진과 달력 칸의 작은 사진 (ADR-049, photo-viewer BR-PV6) | 로그아웃, 연결이 끊기거나 바뀔 때, 계정을 지울 때. 지우거나 바꾼 사진은 그때. 200MB를 넘거나 30일 동안 안 보면 |
| `ImagePicker/`, `ImageManipulator/`, `Camera/`. iPhone은 캐시 폴더 밖의 `tmp/`에 있는 사진도 | 사진을 올릴 때 고르고 찍고 자르고 줄이는 부품이 만든 사본 (ADR-049) | 앱을 켤 때, 로그아웃, 연결이 끊기거나 바뀔 때, 계정을 지울 때 |
| `Export/`. Android는 캐시 폴더가 아니라 `files/`에 있다 | 기록 내보내기가 만드는 동안만 쓰는 파일 (record-export BR-4) | 저장하거나 그만두거나 실패한 바로 뒤. 만들다가 앱이 꺼졌으면 다음에 앱을 켤 때 |
| `setup:{uid}` | 시작 흐름에서 마친 걸음 (ADR-042) | 걸음을 다 지나거나 계정을 지울 때 |
| `theme-settings` | 포인트 색, 화면 모드, 알림을 켰는지와 시각 | 앱을 지울 때 |
| `vote-seen:{uid}`, `album-backfill:{coupleId}` | 본 투표 결과, 옛 사진 목록을 채웠는지 | 앱을 지울 때 |

## 캘린더가 읽는 것
달력 하나를 월·주로 바꿔 보고, 유형은 칩으로 거른다. 한 이벤트가 여러 보기에 함께 나온다.

| 쓰는 곳 | 범위 | 구독 함수 |
|----|------|----------|
| 월·주 보기 | 보이는 첫날부터 마지막 날까지, 모든 유형 | `subscribeEvents(coupleId, { first, last })` |
| 연속 기록 | 고른 유형의 최근 100개. 유형을 골랐을 때만 | `subscribeEventsByType(coupleId, type)` |
| 오늘 탭의 다음 일정, 알림 예약 | 지난 한 주부터 30개 | `subscribeUpcoming(coupleId, today)` |
| 일정 상세 | 일정 하나와 그 사진 | `subscribeEvent(id)`, `subscribeEventPhotos(coupleId, id)` |
| 작년 오늘 | 하루치, 한 번 읽기 | `getEventsOn(coupleId, day)` |

> 사진을 모아 보는 것은 우리 탭의 `album`이 맡는다 (ADR-036).

> **향후 확장**: 구글 캘린더 / 노션 연동은 externalId, externalSource 필드로 대비.
> 연동 기능 자체는 Feature Registry에 experimental로 추가 예정.

## Feature 명명 / 레지스트리 매핑 (단일 진실 소스)
> **규칙**: `featureId` (registry 키) === `features/{폴더}` 폴더명 === **kebab-case 영문**. 셋은 항상 동일 문자열.
> 새 feature 추가 시 **이 표에 먼저 한 줄** 등록 → 그 다음 폴더/스펙 생성. 폴더명을 즉흥적으로 짓지 않는다.

| 기능(한글) | `features/` 폴더 = featureId | 탭/진입점 | Firestore 컬렉션 | status 초기값 |
|------------|------------------------------|-----------|------------------|:-------------:|
| 채팅               | `chat`             | `(tabs)/chat.tsx`              | couples/{id}/messages, couples/{id}/readStates | active       |
| 어디 갈까          | `date-decision`    | 캘린더 탭의 한 줄, 오늘 탭(내 차례일 때) → `(features)/vote` | dateCandidates, voteSessions          | experimental |
| 상태 한 줄         | `mood-share`       | 오늘 탭의 시트                 | moodChecks                            | experimental |
| 데이트 빙고        | `couple-bingo`     | 우리 탭 → `(features)/bingo`   | bingoBoards                           | experimental |
| 자기 전 한 마디    | `night-message`    | 오늘·우리 탭 → `(features)/night-message` | nightMessages                  | experimental |
| 칭찬 저금통        | `compliment-jar`   | 우리 탭 → `(features)/compliment-jar` | compliments                   | experimental |
| 오늘의 밥          | `daily-food`       | 오늘 탭(카메라)·우리 탭 → `(features)/daily-food` | foodLogs                          | experimental |
| 처음 한 것들       | `first-moments`    | 우리 탭 → `(features)/first-moments` | firstMoments                   | experimental |
| 선물 위시리스트    | `gift-wishlist`    | 우리 탭 → `(features)/gift-wishlist` | wishlistItems                  | experimental |
| 오늘의 고마움      | `daily-gratitude`  | 오늘·우리 탭 → `(features)/daily-gratitude` | gratitudeEntries             | experimental |
| 플레이리스트       | `our-playlist`     | 우리 탭 → `(features)/our-playlist`   | playlistSongs                | experimental |

> 라우트명이 폴더명과 다른 경우: `couple-bingo` → `bingo.tsx`, `date-decision` → `vote.tsx` (Expo Router 경로 제약으로 단축).

> 오늘 / 채팅 / 캘린더 / 우리는 **고정 탭**(`app/(tabs)/`) — registry 미등록. 기능은 탭에 등록하지 않는다.
> 두 탭을 모으는 코드는 `components/today`, `components/us`에 둔다 (CLAUDE.md: features 끼리 직접 import 금지).

## 기능별 서브컬렉션 (features가 직접 관리)
| 기능 | 컬렉션 | 주요 필드 |
|------|--------|----------|
| 어디 갈까 | dateCandidates | coupleId, title, createdBy, createdAt (예전 문서에는 category, placeName도 있다) |
| 어디 갈까 | voteSessions | coupleId, status('in_progress'/'revealed'/'cancelled'), choices{uid: 후보 ID}, titles{후보 ID: 제목}, pool?[], drawnId?, startedAt, revealedAt?, cancelledBy?, cancelledAt? |
| 상태 한 줄 | moodChecks | coupleId, userId, date, mood, canMeet, memo (예전 문서에는 energy 도 있다) |
| 데이트 빙고 | bingoBoards | coupleId, boardType('couple'. 'personal'은 예전 개인 판), ownerUid(개인 판만), status('active'/'completed'), items[25], checkedItems{칸: true}, checkedBy{칸: {uid, at}}, photos{칸: {ref, by}}(썸네일은 album에), completedLines[], startedAt, completedAt? |
| 자기 전 한 마디 | nightMessages | coupleId, userId, type(night/morning), text, date |
| 칭찬 저금통 | compliments | coupleId, fromUid, toUid, text, readAt(받은 사람이 읽은 시각, 예전 문서에는 없음), createdAt |
| 오늘의 밥 | foodLogs | coupleId, userId, mealType, name, date, photoUrl, thumb?, heartAt?(상대가 남긴 하트) |
| 처음 한 것들 | firstMoments | coupleId, addedBy, title, date('YYYY-MM-DD'), memo, photoUrl, thumb, eventId(지난 일정에서 남겼을 때), createdAt |
| 선물 위시리스트 | wishlistItems | coupleId, addedBy(갖고 싶은 사람), name, memo, priceRange, link, photoUrl, thumb, received, receivedAt, createdAt |
| 선물 위시리스트 | couples/{coupleId}/wishHolds/{userId} | ids[](내가 찜한 상대의 위시). 본인만 읽고 쓴다 |
| 오늘의 고마움 | gratitudeEntries | coupleId, userId, date, message |
| 플레이리스트 | playlistSongs | coupleId, addedBy, title, artist, period, memo, link, createdAt |

## 메인 탭 구조
| 탭 | 화면 | 주요 기능 |
|----|------|----------|
| 오늘 | 커버와 하루 | 함께한 일수, 상대의 한 줄, 오늘 할 것, 다가오는 일정, 작년 오늘 |
| 채팅 | 실시간 채팅 | 글과 사진, 하트, 고정한 말 한 줄, 읽음 |
| 캘린더 | 월·주 달력 | 유형 칩, 날짜 칸의 사진, 어디 갈까 한 줄, 일정·사진 만들고 고치기 |
| 우리 | 모아 보기 | 사진 묶음, 쌓는 기록, 매일 남기는 것, 설정 톱니 |

> 그 밖의 화면: `app/album/[period]`(사진 묶음), `app/settings/*`(설정·프로필·사귄 날·커버·쓰는 기능·비밀번호·앱 정보·연결 끊기·계정 삭제), `app/(auth)/*`(시작 흐름과 끊긴 화면), `app/legal/[slug]`. 들어갈 수 있는 화면은 `docs/specs/redesign.md` BR-TB3.

## 시작 흐름
```
앱 실행
  ↓
로그인 확인 ── 안 했음 → 첫 화면 → 가입(1걸음) 또는 로그인
  ↓
이름 있음? ── 없음 → 프로필(2걸음)
  ↓
커플 있음? ── 없음 → 커플 연결(3걸음): 코드 만들기 또는 받은 코드 넣기
  │         ── 끊김 → 끊긴 화면: 되돌리기 또는 새로 연결하기
  ↓
방금 이어졌음? ── 예 → 사귄 날(4걸음) → 커버 사진(5걸음)
  ↓
오늘 탭
```
> 상태는 `auth.store`에 있고 `core/auth/place.ts`가 어디에 있어야 하는지 정한다 (ADR-042, [auth-couple.md](specs/auth-couple.md)).


## Firestore 복합 인덱스 (`firestore.indexes.json`)
> 단일 필드(예: `invitations.createdBy`, `photos.eventId`)는 자동 인덱싱 → 복합 인덱스 불필요.
> 아래는 **복합 인덱스만** 정의. 빈 컬렉션에는 즉시 빌드되므로 1차에 2차 인덱스를 함께 배포해도 무해.
> 배포: `firebase deploy --only firestore:indexes` (rules 배포와 함께, stage-1/2). 2026-12-31에 아래의 것을 모두 운영에 올렸다([배포 기록](../tasks/deploy-check.md)).

| 인덱스 (필드 순서) | 쓰는 쿼리 | 범위 |
|--------------------|-----------|:----:|
| `calendarEvents` (coupleId ASC, date ASC) | 월·주 보기의 날짜 범위(`subscribeEvents`) + 다음 일정과 알림(`subscribeUpcoming`) + 작년 오늘(`getEventsOn`) | 1차 |
| `calendarEvents` (coupleId ASC, date DESC) | 지금은 쓰지 않는다(예전 사진 보기). 휴대폰에 깔린 이전 앱이 쓰므로 남겨 둔다 | 1차 |
| `moodChecks` (coupleId ASC, userId ASC, date DESC) | 지난 7일의 기분(`getRecentMoods`, mood BR-7) | 1차 |
| `calendarEvents` (coupleId ASC, type ASC, date DESC) | 유형별 연속 기록(`subscribeEventsByType`, calendar BR-17) | 2차 |
| `voteSessions` (coupleId ASC, status ASC, startedAt DESC) | 고르는 중인 라운드, 가장 최근 결과, 지난 결과(`status` 별 최신순) | 2차 |
| `bingoBoards` (coupleId ASC, status ASC) · (coupleId ASC, status ASC, completedAt DESC) | 지금 판 · 지난 판(나중에 끝낸 것부터) | 2차 |
| `nightMessages` (coupleId ASC, date DESC) | 지난 한 마디(`date < 오늘`, 최신순) — 2026-12-28 추가 | 2차 |
| `foodLogs` (coupleId ASC, date ASC, loggedAt ASC) | 하루치 밥 기록(`subscribeFoodDay`) | 2차 |
| `firstMoments` (coupleId ASC, date DESC) · `wishlistItems` (coupleId ASC, createdAt DESC) · `compliments` (coupleId ASC, toUid ASC, createdAt DESC) · `compliments` (coupleId ASC, fromUid ASC, createdAt DESC) | 네 목록과 우리 탭의 최근 한 줄 — 2026-12-28 추가 | 2차 |
| `playlistSongs` (coupleId ASC, createdAt DESC) | 노래 목록과 우리 탭의 최근 한 줄 | 2차 |
| `album` (date DESC, createdAt DESC) | 우리 탭의 이번 주와 사진 묶음(`subscribeAlbum`, `getAlbumPage`). 같은 날은 나중에 올린 것부터 — 2026-12-29 추가 | 2차 |
| `dateCandidates` (coupleId ASC, createdAt ASC) | 후보 목록(coupleId + 생성순) | 2차 |

> 컨디션 "오늘/상대" 조회는 docId(`{coupleId}_{userId}_{YYYY-MM-DD}`) 직접 get → 인덱스 불필요(ADR-009).
> 새 쿼리에서 `FAILED_PRECONDITION (requires an index)` 가 나오면 콘솔 링크로 추가 후 이 표에 한 줄 기록.

## Security Rules (요약)
세부 규칙은 루트의 `firestore.rules`, `storage.rules` 파일이 진실 소스.

모든 클라이언트 접근은 관리자 전용 `users.accessDisabled`와 탈퇴 표식 `deletionRequestedAt`를 확인한다. 탈퇴 표식은 본인이 최근 재인증 후 연결·토큰·초대를 원자적으로 정리할 때만 만들 수 있고, 생성 후 수정·삭제할 수 없다. 표식이 있는 사람은 자기 표식을 읽고, 자기가 적거나 올린 것을 찾아 지우는 일만 할 수 있다(`isLeaving`, ADR-041). 필드가 없으면 기존 계정과 호환하며 true인 계정은 차단한다. Firestore 권한 평가에 사용자 문서 조회가 추가되며, Storage는 기존 사용자 조회 결과를 재사용한다.

| 컬렉션 | read | write |
|--------|------|-------|
| users | 본인 + 같은 커플 상대방 | 본인. **create 시 coupleId==null 강제**. update 시 coupleId 변경은 `getAfter(couples).memberIds` 로 멤버십 증명 필수 (위조 차단) |
| userTokens | 본인만 | 본인만 (파트너 접근 완전 차단) |
| couples | 멤버 또는 합류 전 조회용 size==1 커플. 끊긴 뒤에는 아직 이 커플을 가리키는 멤버만 | 합류는 유효한 현재 초대 사용·사용자 연결과 원자적으로 size 1→2 변경. 기존 멤버는 사귄 날·커버 사진·고정 메시지 변경과 끊기를 각각 따로 허용. 되돌리기는 끊은 사람이, 두 사람 모두 아직 이 커플을 가리킬 때만(ADR-040) |
| messages | 동일 커플 멤버 | 만들기는 본인 이름으로. 그 뒤로는 `reactions`의 자기 칸만. 고치기와 지우기는 막혀 있다 |
| invitations | 차단되지 않은 인증 사용자(코드 비밀, list 금지) | 생성은 발급자. usedBy 업데이트는 유효한 현재 초대와 커플·가입자 합류를 함께 검증. 삭제는 발급자 또는 usedBy 본인 |
| calendarEvents | 내 coupleId 와 일치 | 내 coupleId 와 일치. 만든 사람은 바뀌지 않는다 |
| photos | 내 coupleId 와 일치 | 만들기는 본인 이름으로. 고치기는 올린 사람만. 지우기는 둘 다 |
| featureSettings | 내 coupleId 와 일치 | 내 coupleId 와 일치 (delete 금지) |
| nightMessages | 내 coupleId 와 일치 | create: 본인 userId. update: **userId·coupleId·date·type 불변** (메타 위변조 금지) |
| dateCandidates / voteSessions / moodChecks / bingoBoards | 내 coupleId 와 일치 | 내 coupleId 와 일치 |
| firstMoments / playlistSongs | 내 coupleId 와 일치 | 만들기는 본인 이름으로. 고치기는 둘 다(넣은 사람·때·일정 불변). 지우기는 처음 한 것들은 적은 사람만, 노래는 둘 다 |
| wishlistItems | 내 coupleId 와 일치 | 적은 사람만. 예전 앱을 위해 상대가 `received`만 바꾸는 것은 받아 준다 |
| wishHolds | 본인만 | 본인만 (상대도 읽을 수 없음) |
| compliments | 내 coupleId 와 일치 | 만들기는 보낸 사람. 그 뒤로는 받은 사람이 `readAt`을 한 번 적는 것만 |
| 그 외 모든 경로 | 차단 | 차단 |

- moodChecks 는 본인 userId 문서만 create/update 가능.
- 화면이 읽는 칸은 종류와 길이를, 하루에 하나씩인 기록과 쓰는 기능은 문서 ID까지 확인한다(ADR-044). 저장하는 칸을 더하면 규칙도 함께 고친다.
- couples / featureSettings 는 클라이언트 delete 금지. moodChecks·messages·gratitudeEntries처럼 평소에 지울 수 없는 기록은 계정을 지우는 사람만 자기 것을 지울 수 있다.
- Storage `couples/{coupleId}/...` 경로는 동일 coupleId 사용자만, 이미지 MIME + 10MB 이하.
- `couples/{coupleId}/photoData` 는 동일 커플 멤버만 get/create/delete, update·list 금지, base64 크기 상한 (ADR-032).
