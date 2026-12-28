# 스펙: 어디 갈까 (date-decision)

> 짝 문서: `docs/architecture.md`(dateCandidates, voteSessions), `firestore.rules`.
> 2026-12-28에 화면별로 확정하고 같은 날 다시 만들었다. 공통 원칙과 크기는 [화면 개편](./redesign.md)에 있다.
> 화면은 `features/date-decision/`, 캘린더의 한 줄은 `components/calendar/VoteLine.tsx`에 있다. 예전 이름은 "둘다좋아"였고, 앱 가칭과 같아 바꿨다. 그 말은 같은 곳을 골랐을 때의 문구로 남겼다.

## 하는 일

가고 싶은 곳을 함께 적어 두고, 각자 하나씩 고른다. 둘 다 고르는 순간 함께 공개된다. 정해진 곳은 바로 일정이 된다.

## 화면

캘린더 탭의 "어디 갈까" 한 줄에서 들어온다. 내 차례면 오늘 탭의 "오늘 할 것" 맨 앞에도 나온다. 들어오면 언제나 지금 상태가 나온다: 아직 못 본 결과 → 고르는 중 → 후보 목록.

1. **후보 목록**: 맨 위 "지난 결과" 한 줄, 후보마다 적은 사람의 프로필, 아래 고정 입력과 "고르기 시작". 왼쪽으로 밀어 하나씩 지운다. 화면 읽기에서는 동작 메뉴의 "지우기"로 지운다.
2. **고르는 중**: 맨 위에 두 사람의 상태를 나란히("지우 · 골랐어요", "나 · 내 차례"). 줄을 눌러 고르고 아래 버튼 "방탈출로 고르기"로 확정한다. 목록 끝에 "고르기 그만두기".
3. **결과**: 같으면 "둘 다 좋아"와 곳의 이름. 다르면 두 선택을 나란히, "이 둘로 다시"와 "하나 뽑아 주기".
4. **지난 결과**: 머리말의 시계 아이콘. 최근 30개.

| 상태 | 모습 |
| --- | --- |
| 후보 없음 | "가고 싶은 곳을 적어 주세요"와 예시 칩 |
| 후보 1개 | "고르기 시작"이 흐림, "후보가 둘은 있어야 해요" |
| 이미 적은 곳 | "이미 적어 둔 곳이에요". 보내지 않는다 |
| 내 차례(상대는 고름) | 상대 칸에 체크, 내 칸 코랄. 무엇을 골랐는지는 보이지 않는다 |
| 나만 고름 | "지우를 기다리는 중", "다른 곳을 누르면 바꿀 수 있어요" |
| 둘 다 고름, 같음 | "일정으로 만들기" |
| 둘 다 고름, 다름 | 버튼 둘. 둘 중 하나가 목록에서 지워졌으면 "하나 뽑아 주기"만 |
| 뽑아 준 뒤 | 뽑힌 쪽에 "이번엔 여기", "일정으로 만들기" |
| 결과를 보는 동안 상대가 새로 시작 | 결과는 그대로 두고 "지우가 고르기를 새로 시작했어요"와 "고르러 가기" |
| 읽기 실패 | "불러오지 못했어요"와 다시 시도. 지난 결과만 읽지 못했으면 그 줄만 나오지 않는다 |
| 저장 실패 | 적은 글과 고른 곳을 남기고 그 자리에서 알린다. 인터넷이 끊겨 있으면 바로 |

카테고리와 장소는 다루지 않는다.

## 비즈니스 룰

- **BR-1**: 후보는 두 사람이 함께 쓴다. 누가 적거나 지워도 상대 화면에 바로 나온다.
- **BR-2**: 고를 때 후보의 제목을 라운드에 함께 적는다(`titles`). 자기가 고른 후보의 제목만 쓸 수 있다.
- **BR-3**: 한 라운드는 `voteSessions` 문서 하나다. `choices = { [uid]: candidateId }`. 고르는 중인 라운드가 있으면 새로 만들지 않고 거기에 함께한다. 두 사람이 같은 순간에 시작했으면 나중 것 하나만 남기고 그만둔 것으로 한다.
- **BR-4**: 둘 다 고르기 전에는 상대가 골랐다는 것만 보여 준다. 데이터는 내려오므로 화면에서만 가린다. 둘이 쓰는 앱이라 그대로 둔다.
- **BR-5**: 두 사람이 모두 고르면 같은 쓰기에서 `status`가 `revealed`가 된다. 같은 순간에 골라도 둘 다 남는다(ADR-047).
- **BR-6**: 새로 시작해도 후보 목록은 그대로다.
- **BR-7**: 정해진 곳은 "일정으로 만들기"로 이어진다. 새 일정 화면이 제목과 데이트 유형을 채운 채 열리고, 날짜는 사람이 고른다.
- **BR-8**: 후보는 고르는 중이 아닐 때만 지운다. 앞의 것이 지워지기를 기다리지 않고 이어서 지울 수 있다. 적던 글은 라운드가 시작되거나 끝나도 남는다. 지운 뒤에도 결과에는 적어 둔 제목이 남는다. 제목을 적지 않던 예전 결과는 남은 후보에서 찾고, 없으면 "지워진 후보"다.
- **BR-9**: 공개되기 전에는 바꿀 수 있고 마지막에 고른 것이 남는다.
- **BR-10**: 줄을 누르는 것만으로는 저장하지 않는다. 상대가 이미 골랐다면 확정하는 순간 공개되기 때문이다.
- **BR-11**: 고르는 중에는 누구나 그만둘 수 있다. 확인을 거치고, 후보는 남는다(`status: cancelled`). 공개된 뒤에는 그만둘 수 없다.
- **BR-12**: 서로 다르면 두 후보만으로 다시 고르거나(`pool`) 둘 중 하나를 뽑는다(`drawnId`). 뽑기는 한 번뿐이고 두 휴대폰의 결과가 같다. 같은 순간에 함께 뽑아도 그렇다.
- **BR-13**: 내가 없는 사이 공개된 결과는 다음에 들어올 때 한 번 먼저 보여 준다. 본 것은 기기에 적어 둔다. 공개된 지 7일이 지난 결과는 새로 알리지 않는다.
- **BR-14**: 캘린더 탭의 한 줄은 지금 상태를 적는다. 고르는 중이 아니면 "함께 고르기", 내 차례면 코랄로 "내 차례", 골랐으면 "지우를 기다리는 중". 먼저 고르고 기다린 사람이 결과를 알 수 있게, 못 본 결과(BR-13)가 있으면 코랄로 "결과가 나왔어요". 기능을 끄면 나오지 않는다.

## 데이터 모델

```ts
interface DateCandidate { id; title; createdBy; createdAt }
interface VoteSession {
  id: string;
  status: 'in_progress' | 'revealed' | 'cancelled';
  choices: Record<string, string>;  // { [uid]: 후보 ID }
  titles: Record<string, string>;   // { [후보 ID]: 제목 }
  pool: string[] | null;            // 고를 수 있는 후보. null이면 모두
  drawnId: string | null;           // 뽑힌 후보
  startedAt: Date | null;
  revealedAt: Date | null;
}
```

보안 규칙은 `choices`에서 자기 것만, `pool` 안에서만, 공개 전에만 바꾸게 한다. 그만두기와 뽑기는 따로 허용한다. 라운드는 지울 수 없다. 제목을 적지 않는 예전 앱도 고를 수 있다. 예전 앱은 `pool`과 `cancelled`를 모른다. `pool` 밖을 고르면 서버가 거부한다.

## BR ↔ 테스트 매핑

`rounds.test.ts`와 `subscribeCandidates.test.ts`는 `features/date-decision/__tests__/`, `vote.test.tsx`와 `calendar.test.tsx`는 `__tests__/app/`, `calendar-vote-rules.test.ts`, `at-once.test.ts`, `experimental-integrity.test.ts`는 `__tests__/integration/`에 있다.

| BR | 종류 | 위치 | 테스트 |
|----|------|------|--------|
| BR-1 | 단위·통합 | subscribeCandidates.test.ts, rounds.test.ts, calendar-vote-rules.test.ts | 바로 반영, 다른 커플 제외, 함께 적고 지움 |
| BR-2 | 단위·통합 | rounds.test.ts, calendar-vote-rules.test.ts | 이름과 함께 공개, 상대가 고른 후보의 이름은 못 바꿈 |
| BR-3 | 단위·통합 | rounds.test.ts, calendar-vote-rules.test.ts, at-once.test.ts | 빈 라운드, 고르는 중이면 함께함, 함께 시작해도 하나 |
| BR-4 | 단위·화면 | rounds.test.ts, vote.test.tsx | 한 사람만 고르면 공개하지 않음, 골랐다는 것만 보임 |
| BR-5 | 단위·화면·통합 | rounds.test.ts, vote.test.tsx, calendar-vote-rules.test.ts, at-once.test.ts, experimental-integrity.test.ts | 둘 다 고르면 공개, 혼자 공개할 수 없음, 같은 순간에 고름 |
| BR-6 | 단위 | rounds.test.ts | 후보 목록은 그대로 |
| BR-7 | 화면 | vote.test.tsx | 같으면 일정으로 이어짐 |
| BR-8 | 단위·화면 | rounds.test.ts, vote.test.tsx | 하나씩 이어서 지움, 지운 뒤에도 이름이 남음, 적던 글이 남음 |
| BR-9 | 단위·화면 | rounds.test.ts, vote.test.tsx | 마지막 것이 남음, 기다리는 동안 바꾸기 |
| BR-10 | 화면 | vote.test.tsx | 줄을 누른 뒤 버튼으로 확정 |
| BR-11 | 단위·화면·통합 | rounds.test.ts, vote.test.tsx, calendar-vote-rules.test.ts | 묻고 그만둠, 공개된 뒤에는 불가 |
| BR-12 | 단위·화면·통합 | rounds.test.ts, vote.test.tsx, calendar-vote-rules.test.ts, at-once.test.ts | 둘로 좁히기, 한 번만 뽑기, 함께 뽑기 |
| BR-13 | 화면 | vote.test.tsx, calendar.test.tsx | 한 번 먼저, 오래된 결과, 보는 동안 새로 시작, 캘린더에서 알림 |
| BR-14 | 화면 | calendar.test.tsx | 다섯 가지 문구와 코랄, 기능을 끔 |
