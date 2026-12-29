# 스펙: 기록 내보내기 (7단계)

> 기준: 사용자 선택(2026-11-07), `tasks/stage-7.md`, `docs/architecture.md`의 내보내기 형식. 2026-12-29에 들어가는 곳과 문구를 새 설정에 맞추고 Android에서도 되게 했다. 담는 내용은 그대로다.

## 하는 일
두 사람의 기록과 읽을 수 있는 사진을 JSON 파일 하나로 모아 저장한다. 자동 백업이나 앱으로 다시 불러오기는 없다.

## 화면
설정의 "우리" 묶음에 "기록 내보내기" 한 줄이 있고, 연결 끊기와 계정 삭제 화면에도 같은 일을 하는 글씨가 있다(`components/useExportRecords.ts`).

1. 무엇이 담기는지, 암호가 없다는 것, 다시 불러올 수 없다는 것, 연결을 끊은 뒤에도 파일은 남는다는 것을 알리고 "파일 만들기"를 묻는다.
2. 모으는 동안 그 줄에 "기록을 모으고 있어요"와 진행 표시. 다시 누를 수 없다.
3. 원본이 빠지는 사진이 있으면 몇 장인지 알리고 "그대로 만들기"를 묻는다.
4. 저장할 곳을 고른다. iPhone은 공유 창이, Android는 폴더 고르기("문서"부터)가 열린다. Android는 폴더를 고르면 말없이 끝나므로 "파일로 저장했어요"라고 알린다.

| 상태 | 모습 |
| --- | --- |
| 기록이 하나도 없음 | 빈 목록이 든 파일이 만들어진다 |
| 내보내지 못함 | "내보내지 못했어요"와 까닭. 다시 누를 수 있다 |
| 인터넷 끊김 | 누를 수 없다 |

## 비즈니스 룰
- **BR-1**: 현재 활성 커플 멤버만 서버에서 읽으며 시작·완료 시 연결을 확인한다. users/userTokens/invitations/Auth는 파일에 포함하지 않는다. 상대 커플 기록도 제외한다.
- **BR-2**: 14개 공유 컬렉션과 messages를 문서 ID 순서로 페이지당 200개 읽는다. 기록에서 참조한 현재 커플의 photoData는 중복 없이 포함한다. 빙고 칸과 처음 한 것들·위시리스트에 붙은 사진도 포함한다. 본인만 보는 찜(`wishHolds`)은 상대와 나눌 파일에 담지 않는다. 없는 원본·잘못된 참조는 missingPhotos, 이전 Storage/외부 URL은 externalPhotos에 기록하고 공유 전에 알린다. 연결을 한순간 놓친 것은 두 번까지 다시 읽는다. 그 밖의 서버 오류는 누락으로 숨기지 않고 전체 내보내기를 실패 처리한다.
- **BR-3**: 종류별 1,000개, 직렬화한 JSON 8,000,000자 상한을 넘으면 오류를 반환한다. 일부 기록을 몰래 잘라 성공 처리하지 않는다.
- **BR-4**: 저장 위치는 사용자가 고른다. iOS는 JSON 임시 파일을 만든 뒤 시스템 공유 시트를 열고, 성공·취소·실패 후 임시 파일 삭제를 시도한다. Android는 고른 폴더에 바로 쓰고, 다 쓰지 못하면 남은 조각을 지운다. 고르기를 그만두면 저장 성공으로 표시하지 않는다. 별도 암호 없음·자동 복원 없음·해제 후에도 사본이 남는다는 점을 생성 전에 안내한다.

## Edge case
| 상황 | 동작 |
| --- | --- |
| 네트워크·서버 권한 오류 | 캐시를 완전한 백업처럼 사용하지 않고 실패 안내 |
| 내보내는 도중 해제 | 마지막 연결 확인이 실패하면 공유하지 않음 |
| 상대방이 기록 수정 | 여러 읽기가 하나의 시점으로 고정되지 않음. 내보내기 중 수정은 파일에 일부 반영될 수 있음 |
| 사진 원본 없음·과거 저장소 URL | 누락/외부 사진 목록과 원래 링크 유지, 사용자 확인 후 공유 |
| 저장 공간 부족·공유 취소 | 실패/취소 처리. 저장 완료 문구를 임의로 표시하지 않음 |
| 임시 파일 삭제 실패·프로세스 강제 종료 | OS 캐시에 사본이 남을 수 있음. 완전 삭제 보장 아님 |
| Android에서 "다운로드"처럼 시스템이 막은 폴더 | Android 11부터는 고를 수 없다고 시스템이 알린다. 다른 폴더를 고른다. Android 10에서는 고를 수 있고 그대로 저장된다 |
| 날짜·타임존 | exportedAt은 ISO UTC. Firestore Timestamp는 SDK JSON 형식 유지 |

## API 시그니처
```ts
buildCoupleExport(coupleId: string, uid: string): Promise<CoupleExport>
shareCoupleExport(backup: CoupleExport): Promise<boolean>
```
첫 함수는 권한·서버 읽기·개수·용량 오류를 던진다. 두 번째는 파일/공유 오류를 던지고 취소 시 false를 반환한다. iOS에서 true는 공유 시트의 완료 응답이며 대상 앱의 영구 보관 검증은 아니다. Android에서 true는 고른 폴더에 다 썼다는 뜻이다.

## Firestore / Storage 쓰기 패턴
서버 쓰기는 없다. 기존 읽기 권한으로 서버 조회하며 Storage 다운로드는 하지 않는다. iOS는 cacheDirectory에 잠시 파일을 쓴다. Android는 고른 폴더에 쓸 권한만 받고, 저장소 전체 권한은 쓰지 않는다.

## 데이터 모델
새 서버 컬렉션 없음. 파일은 format, version, exportedAt, coupleId, couple(멤버 ID·시작일·기념일), records, photoData, missingPhotos, externalPhotos를 담는다. 형식은 `twowo-couple-export`, 버전 1이다. 썸네일/data URL은 원래 기록 안에 포함된다. 참조가 끊긴 고아 photoData는 목록 조회 권한이 없으므로 내보내지 않는다.

## 보안 규칙
기존 isMyCouple 접근 규칙 사용, 완화 없음. 내보낸 파일은 별도 암호화하지 않으므로 사용자가 저장 위치와 전달 대상을 선택한다.

## 다른 기능과의 연계
설정이 core/export를 호출한다. 사진·채팅·일정·실험 기능의 서버 문서를 읽되 features 모듈끼리 import하지 않는다. 이전 커플 기록 복원과 자동 백업은 별도 후속 범위다.

## 테스트
단위: 파일 생성·공유 취소·쓰기/공유 실패 시 정리(iOS와 Android). 통합: 서버 권한, 200개 넘는 페이지, 누락 사진, 개수·용량 상한. 화면: 누락 확인 취소·오류 후 재시도. Android 가상 휴대폰에서는 사진 115~119장이 든 3.4 MB 파일을 "문서"와 이름에 한글·빈칸·`%`가 든 폴더(Android 16), "다운로드"(Android 10)에 저장하고 열어 보았다. 실제 휴대폰의 파일 저장은 아직 미확인이다.

## BR ↔ 테스트 매핑
| BR | 종류 | 위치 | 테스트 이름 |
| --- | --- | --- | --- |
| BR-1 | 통합 | __tests__/integration/export-and-photo-delete.test.ts | 페이지를 넘는 공유 기록·사진 / outsider·disabled·disconnected 거부 |
| BR-2 | 단위·통합·화면 | core/utils/firestore.test.ts / __tests__/integration/export-and-photo-delete.test.ts / __tests__/app/settings-export.test.tsx | 한순간 끊긴 읽기 / 누락·잘못된 참조·외부 사진 / 사진 원본 누락 취소 |
| BR-3 | 통합·화면 | __tests__/integration/export-and-photo-delete.test.ts / __tests__/app/settings-export.test.tsx | 1000개·용량 상한 / 실패 후 재시도 |
| BR-4 | 단위·화면 | core/export/shareExport.test.ts / __tests__/app/settings-export.test.tsx | JSON 공유·취소·write/share 오류·임시 파일 정리, Android의 폴더 저장·취소·조각 지우기·저장 알림 |
