# 디자인 시스템

> **이 문서는 참고용 디테일**. AI 가 자동 작업 시 매번 읽는 룰북은 `FRONTEND_RULES.md`.
> 여기는 *왜 그렇게 결정했는지* / *깊은 디테일이 필요할 때* 만 참고.


> `/design-system/` 폴더의 코드 진실 소스. 이 문서는 **토큰과 컴포넌트의 의도/규칙**을 정의한다.
> 색상값/폰트 크기는 코드(`design-system/tokens.ts`) 가 단일 진실 소스 — 여기 표는 동기화 권장.

## 결정 요약
- **모드**: 밝은 화면과 어두운 화면 모두 (ADR-033)
- **폰트**: Pretendard (한글 가독성, 무료, ADR-011)
- **간격**: 4pt 그리드
- **아이콘**: `lucide-react-native` (ADR-013)
- **햅틱**: `expo-haptics`
- **애니메이션**: Reanimated 4

---

## 색상 팔레트
**원칙**: 노란 기 없는 흑백 바탕(흰색·무채색 회색·먹색)에 포인트 색 하나(코랄 오렌지)를 꼭 필요한 곳(주요 버튼, 오늘, 선택된 탭, 함께한 날 숫자)에만 쓴다. 선택 상태(세그먼트 등)는 먹색으로 표시한다. (2026-11-04 종이색+로즈 → 흑백+코랄 오렌지)

| 토큰 | 값 | 용도 |
|------|----|------|
| `bg.base`        | `#FFFFFF` | 앱 배경 (흰색) |
| `bg.surface`     | `#FFFFFF` | 카드, 시트 배경 |
| `bg.subtle`      | `#F5F5F5` | 비활성 영역, 회색 톤 카드 |
| `text.primary`   | `#111111` | 본문, 헤더 |
| `text.secondary` | `#5C5C5C` | 보조 문구, 라벨 |
| `text.muted`     | `#8A8A8A` | 비활성/플레이스홀더 |
| `text.inverse`   | `#FFFFFF` | 컬러 버튼 위 텍스트 |
| `accent.primary` | `#F2603A` | 주요 CTA, 오늘, 선택된 탭 (코랄 오렌지) |
| `accent.ink`     | `#C4421C` | 포인트 색을 **글씨**로 쓸 때(링크·오늘·숫자). 흰 바탕 작은 글씨 대비 확보. 다크 모드는 primary 와 같음 |
| `accent.coral`   | `#F59A80` | 운동 이벤트 점 |
| `accent.warm`    | `#F2B544` | 데이트 이벤트 점, 빙고 강조 |
| `accent.calm`    | `#A3B8C2` | 일반 일정 점, 컨디션 good |
| `border.subtle`  | `#EBEBEB` | 목록 구분선 |
| `border.strong`  | `#D6D6D6` | 입력 필드, 섹션 머리말 구분선 |
| `status.success` | `#3F8F5B` | 성공 토스트 |
| `status.warning` | `#D9902B` | 경고 |
| `status.danger`  | `#D64545` | 위험(해제, 삭제) |
| `overlay`        | `rgba(17,17,17,0.4)` | 모달 배경 |

이벤트 타입별 점 색상은 `components/event/types.ts`가 정한다(캘린더 스펙 BR-9): 데이트 `accent.primary`, 운동 `accent.warm`, 일정 `text.muted`.

테마와 무관한 색: `avatarTones`(사진이 없을 때의 프로필 원, 차분한 두 색), `scrim`(사진 위 흰 글씨 뒤의 어두운 막), `white`, `black`. `toggle`은 스위치의 켬·끔 색으로 테마마다 다르다.

못 누르는 `Button`은 색을 흐리게 하지 않고 회색(`bg.subtle`, `text.muted`)으로 바꾼다.

---

## 타이포그래피
| 토큰 | 크기/줄높이 | 굵기 | 용도 |
|------|------------|------|------|
| `display`  | 34 / 42 | 700 | 함께한 일수, 초대 코드. 화면당 한 번 |
| `title1`   | 22 / 30 | 700 | 화면 제목 |
| `title2`   | 20 / 28 | 600 | 화면의 주인공 문장, 상세 제목 |
| `title3`   | 17 / 24 | 600 | 크게 쓰는 한 줄 입력, 머리말 이름 |
| `body`     | 15 / 22 | 400 | 본문 기본 |
| `bodyBold` | 15 / 22 | 600 | 본문 강조 |
| `caption`  | 13 / 18 | 400 | 보조 설명 |
| `tiny`     | 11 / 15 | 500 | 탭 이름, 메타 |
| `button`   | 15 / 20 | 600 | 버튼 텍스트 |
| `label`    | 12 / 17 | 600 | 섹션 머리말 (`SectionHeader`) |

글자가 아닌 크기는 `size`에 둔다: 누르는 영역 44, 목록 한 줄 54, 썸네일 40, 커버 216, 프로필 28·32·56·96, 아이콘 16·20·24, 새로 온 것의 점 7. (2026-12-28 화면 개편, `docs/specs/redesign.md`)

> Pretendard 가 로드 안 됐을 때 fallback: 시스템 폰트 (`-apple-system`).
> 폰트 로드는 0단계에서 `expo-font` 로 처리.

---

## 간격 (4pt 그리드)
| 토큰 | 값 |
|------|----|
| `space.0` | 0 |
| `space.1` | 4 |
| `space.2` | 8 |
| `space.3` | 12 |
| `space.4` | 16 |
| `space.5` | 20 |
| `space.6` | 24 |
| `space.8` | 32 |
| `space.10` | 40 |
| `space.12` | 48 |

**원칙**: padding/margin 직접 숫자 금지. 항상 토큰 사용.

---

## 모서리 (radius)
| 토큰 | 값 |
|------|----|
| `radius.sm` | 4 |
| `radius.md` | 6 |
| `radius.lg` | 10 |
| `radius.xl` | 14 |
| `radius.pill` | 999 |

---

## 그림자 (iOS)
| 토큰 | shadowColor/Opacity/Radius/Offset |
|------|-----------------------------------|
| `shadow.sm` | #000 / 0.03 / 2 / (0,1) |
| `shadow.md` | #000 / 0.06 / 8 / (0,4) |
| `shadow.lg` | #000 / 0.1 / 16 / (0,8) |

그림자는 떠 있는 요소(토스트·시트·FAB)에만 쓴다. 목록·섹션은 그림자 대신 `hairline`(0.5) 구분선.

Android 는 `elevation` 으로 매핑 (sm=2, md=4, lg=8).

---

## 공통 컴포넌트 (`/design-system/`)

### Button
```ts
interface ButtonProps {
  label: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';   // 기본 primary
  size?: 'sm' | 'md' | 'lg';                                 // 기본 md
  iconLeft?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
  // 접근성
  accessibilityLabel?: string;
}
```
- 탭 시 `expo-haptics`의 `selectionAsync()` 호출
- loading 상태에서는 라벨 자리에 스피너만

### Card
```ts
interface CardProps {
  children: React.ReactNode;
  padding?: keyof typeof space;     // 기본 'space.4'
  variant?: 'plain' | 'elevated';   // elevated = shadow.sm
  onPress?: () => void;             // 있으면 Pressable, 없으면 View
}
```

### Input / TextField
```ts
interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  error?: string;
  multiline?: boolean;
  maxLength?: number;
  keyboardType?: 'default' | 'email-address' | 'number-pad';
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words';
}
```
- error 가 있으면 `border.strong` → `status.danger`, 아래에 에러 메시지
- maxLength 가 있으면 우측 하단에 카운터

### Sheet
```ts
interface SheetProps { visible: boolean; onClose: () => void; title?: string; locked?: boolean; children: ReactNode; testID?: string; }
```
- 내용 높이만큼 올라오고 화면을 넘으면 안에서 스크롤한다. 배경은 `overlay` 색. `locked`면 바깥을 눌러도 닫히지 않는다.
- 시트 안의 할 일은 `SheetAction`(아이콘과 글자 한 줄), 가장 중요한 하나만 `Button`.
- 한 모달이 닫히는 사이에 다른 모달을 열지 않는다. 시트 안에서 내용을 바꾸고, 사진 보기는 시트의 자식으로 그린다.

### 머리말·목록·입력
- `ScreenHeader`(뒤로 또는 닫기, 제목, 오른쪽 하나)와 `TabHeader`(탭의 제목). 인터넷이 끊기면 바로 아래에 `OfflineStrip`이 나온다.
- `Row`: 54 높이의 목록 한 줄. 누르는 단추를 따로 두려면 `Row` 바깥에 놓는다(겹치면 소리로 읽을 때 닿지 않는다).
- `Segment`(둘·셋 가운데 고르기), `Chip`(여럿 가운데 고르기), `Toggle`(켜고 끄기. iOS 26의 손잡이 색 문제로 `Switch`를 직접 쓰지 않는다).
- `Composer`: 아래에 고정된 입력 줄. `FormScroll`: 폼을 담는 스크롤.
- `Avatar`·`AvatarPair`: 프로필 사진. 없으면 `avatarTones` 원에 이름 첫 글자.
- `LoadFailed`(읽지 못함), `SaveFailed`(저장하지 못함).

### EmptyState
```ts
interface EmptyStateProps {
  title: string;
  description?: string;
  action?: { label: string; onPress: () => void };
}
```
- 그림(일러스트) 없이 왼쪽 정렬 문장 두 줄. 제목은 상황 서술("아직 ~가 없어요"), 설명은 할 수 있는 일을 담백하게("~할 수 있어요").

### SectionHeader
```ts
interface SectionHeaderProps { title: string; right?: ReactNode; }
```
- 영역마다 카드를 씌우지 않는다. `label` 머리말 + 아래 hairline 으로 영역을 구분한다.

### 화면 문구·장식 원칙 (2026-11 개편)
- UI 문구·라벨·탭·버튼에 이모지를 쓰지 않는다. 사용자가 직접 입력한 내용(일정 제목, 메시지)은 그대로 둔다.
- 아이콘은 의미가 필요한 곳에만 `lucide-react-native` 로. 장식용 아이콘 배지 금지.
- "~해보세요" 권유형 대신 상태 서술형. 줄표(—)로 문장 잇지 않는다.
- 같은 모양의 둥근 카드 반복 대신 목록 + 구분선. 강조는 굵기·크기·액센트 색 중 하나만.

### LoadingState
- `Spinner` 컴포넌트: 화면 중앙 작은 스피너 (액션 로딩)
- `Skeleton` 컴포넌트: 리스트/카드 자리표시자 (네트워크 첫 로딩)
- 규칙: 화면 진입 첫 로딩 = Skeleton, 사용자 액션 = Spinner

### Toast
```ts
toast.success('저장됐어요');
toast.error('네트워크 오류');
toast.info('아직 입력 전이에요');
```
- 상단 4초, dismiss 가능

### ErrorBoundary
- `(tabs)` 그룹 루트와 앱 루트에 2단으로 배치 (`frontend.md` 참고)

---

## 아이콘
**라이브러리**: `lucide-react-native` (ADR-013)

표준 사용 매핑:
| 용도 | 아이콘 |
|------|--------|
| 홈 탭 | `Home` |
| 캘린더 탭 | `Calendar` |
| 둘다좋아 탭 | `Heart` |
| 실험실 탭 | `Beaker` |
| 설정 탭 | `Settings` |
| 사진 첨부 | `ImagePlus` |
| 카메라 | `Camera` |
| 삭제 | `Trash2` |
| 편집 | `Pencil` |
| 닫기 | `X` |
| 체크 | `Check` |
| 빙고 셀 | `Sparkles` (완성 시) |
| 컨디션: great | `Smile` |
| 컨디션: good | `Meh` (변형) |
| 알림 | `Bell` |
| 더보기 | `MoreHorizontal` |

크기 기본: 20. 탭바 24. 빈 상태 일러스트 자리: 48.

---

## 햅틱 패턴 (`expo-haptics`)
| 상황 | 호출 |
|------|------|
| 버튼/토글 탭 | `selectionAsync()` |
| 성공 (저장, 매칭, 빙고) | `notificationAsync('success')` |
| 실패 / 에러 | `notificationAsync('error')` |
| 위험 액션 직전 (해제 모달 열림) | `notificationAsync('warning')` |
| 빙고 라인 완성 | `notificationAsync('success')` 후 짧은 진동 추가 |

**원칙**: 햅틱은 의미 있는 상태 변화에만. 스크롤/입력 중에는 호출 금지.

---

## 애니메이션
**라이브러리**: `react-native-reanimated` v3 (기본), `lottie-react-native` (축하 한 곳)

| 위치 | 도구 | 노트 |
|------|------|------|
| 탭 전환 | Expo Router 기본 | 커스텀 X |
| 모달/시트 진입 | Reanimated | 200~300ms ease-out |
| 빙고 셀 체크 토글 | Reanimated `withTiming` | scale 0.9 → 1.0 |
| 매칭 성공 화면 | Lottie (confetti) | 한 번만 재생, 자동 dismiss |
| 컨디션 카드 갱신 | Reanimated 페이드 | 150ms |
| 로딩 스피너 | RN 기본 ActivityIndicator | 별도 애니메이션 X |

원칙: 200ms 이하의 마이크로 인터랙션은 적극, 그 이상은 신중. 사용자 입력을 막는 애니메이션은 절대 금지.

---

## 다크모드 (보류)
- ADR-010 에 따라 1차 릴리즈는 라이트 전용.
- 단, **색상은 모두 토큰**으로 — 추후 다크 토큰만 추가하면 됨. 직접 HEX 박지 말 것.

---

## 접근성 (배포 직전 보강 예정)
- 모든 인터랙티브 컴포넌트는 `accessibilityLabel` 필수
- 텍스트 대비는 본문 4.5:1, 큰 텍스트 3:1 유지 (위 팔레트 검증 완료)
- 폰트 동적 조정은 배포 직전 검토
