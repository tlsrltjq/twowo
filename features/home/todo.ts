import { iGa, waGwa } from '../../core/utils/josa';

/** 하루의 시간대(KST). 자정부터 5시까지는 어젯밤이 이어지는 것으로 본다. */
export type Band = 'morning' | 'day' | 'evening' | 'late';

export function bandAt(hour: number): Band {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'day';
  return hour >= 17 ? 'evening' : 'late';
}

export type TodoId = 'vote' | 'gratitude' | 'compliment' | 'morning' | 'night' | 'mood' | 'breakfast' | 'lunch' | 'snack' | 'dinner' | 'since' | 'cover';

export interface Todo {
  id: TodoId;
  title: string;
  sub: string;
  /** 내 차례라 코랄로 표시한다 */
  mine: boolean;
}

/** 두 사람이 했는지 */
export interface Both { me: boolean; partner: boolean }

export interface TodoInput {
  hour: number;
  partnerName: string;
  isOn: (featureId: string) => boolean;
  /** 고르는 중인 투표. 없으면 null */
  vote: Both | null;
  gratitude: Both;
  unreadCompliments: number;
  morning: Both;
  night: Both;
  mood: Both;
  meals: Record<'breakfast' | 'lunch' | 'snack' | 'dinner', Both>;
  hasSince: boolean;
  hasCover: boolean;
}

export const MAX_TODOS = 3;

type Daily = 'morning' | 'night' | 'mood' | 'gratitude' | 'breakfast' | 'lunch' | 'snack' | 'dinner';

const FEATURE: Record<Daily, string> = {
  morning: 'night-message', night: 'night-message', mood: 'mood-share', gratitude: 'daily-gratitude',
  breakfast: 'daily-food', lunch: 'daily-food', snack: 'daily-food', dinner: 'daily-food',
};

const BY_BAND: Record<Band, Daily[]> = {
  morning: ['morning', 'mood', 'breakfast'],
  day:     ['lunch', 'mood', 'snack'],
  evening: ['dinner', 'gratitude', 'night'],
  late:    ['night'],
};

const TITLE: Record<Daily, string> = {
  morning: '좋은 아침 한 마디', night: '잘자 한 마디 남기기', mood: '내 상태 한 줄 남기기', gratitude: '오늘의 고마움 적기',
  breakfast: '아침 밥 찍기', lunch: '점심 밥 찍기', snack: '간식 찍기', dinner: '저녁 밥 찍기',
};

function subOf(id: Daily, partnerDid: boolean, name: string): string {
  if (id === 'gratitude') return partnerDid ? `${iGa(name)} 먼저 적었어요 · 적으면 열려요` : '서로 적으면 열려요';
  if (id === 'mood') return partnerDid ? `${iGa(name)} 먼저 남겼어요` : '지금 어떤지 한 줄로';
  if (id === 'morning') return partnerDid ? `${iGa(name)} 먼저 인사했어요` : '하루를 여는 인사';
  if (id === 'night') return partnerDid ? `${iGa(name)} 먼저 남겼어요` : '자기 전에 한 마디';
  return partnerDid ? `${iGa(name)} 먼저 올렸어요` : '아직 둘 다 안 올렸어요';
}

const statusOf = (input: TodoInput, id: Daily): Both =>
  id === 'morning' || id === 'night' || id === 'mood' || id === 'gratitude' ? input[id] : input.meals[id];

const daily = (input: TodoInput, id: Daily, mine: boolean): Todo =>
  ({ id, title: TITLE[id], sub: subOf(id, statusOf(input, id).partner, input.partnerName), mine });

/**
 * 오늘 할 것(BR-TD1~3). 내 차례 → 상대가 먼저 한 것 → 둘 다 안 한 것 → 채워 넣을 것 순서로 세 개까지.
 * 내가 끝낸 것과 꺼 둔 기능은 나오지 않는다.
 */
export function pickTodos(input: TodoInput): Todo[] {
  const { partnerName: name, isOn } = input;
  const turn: Todo[] = [];
  if (isOn('date-decision') && input.vote?.partner && !input.vote.me) {
    turn.push({ id: 'vote', title: '어디 갈지 고르기', sub: `${iGa(name)} 골랐어요 · 내 차례예요`, mine: true });
  }
  if (isOn(FEATURE.gratitude) && input.gratitude.partner && !input.gratitude.me) turn.push(daily(input, 'gratitude', true));
  if (isOn('compliment-jar') && input.unreadCompliments > 0) {
    turn.push({
      id: 'compliment', title: '새 칭찬 열어 보기', mine: true,
      sub: input.unreadCompliments === 1 ? `${iGa(name)} 새로 넣었어요` : `${iGa(name)} 넣은 칭찬이 ${input.unreadCompliments}개 있어요`,
    });
  }

  const now = BY_BAND[bandAt(input.hour)]
    .filter(id => isOn(FEATURE[id]) && !statusOf(input, id).me && !turn.some(t => t.id === id));
  const partnerFirst = now.filter(id => statusOf(input, id).partner);
  const neither = now.filter(id => !statusOf(input, id).partner);

  const fill: Todo[] = [];
  if (!input.hasSince) fill.push({ id: 'since', title: '사귄 날 정하기', sub: '며칠째인지 세어 드려요', mine: false });
  if (!input.hasCover) fill.push({ id: 'cover', title: '커버 사진 걸기', sub: '이 화면 맨 위에 크게 걸려요', mine: false });

  return [...turn, ...[...partnerFirst, ...neither].map(id => daily(input, id, false)), ...fill].slice(0, MAX_TODOS);
}

/** 끝난 뒤 이어서 나올 것의 이름 */
const NEXT_NAME: Record<Daily, string> = {
  morning: '좋은 아침 한 마디', mood: '상태 한 줄', breakfast: '아침 밥', lunch: '점심 밥', snack: '간식',
  dinner: '저녁 밥', gratitude: '오늘의 고마움', night: '잘자 한 마디',
};

/** 다 끝냈을 때의 두 줄(BR-TD4). 다음 시간대에 나올 것이 없으면 둘째 줄은 비운다. */
export function doneText(hour: number, isOn: (featureId: string) => boolean): { title: string; next: string | null } {
  const band = bandAt(hour);
  const last = band === 'evening' || band === 'late';
  const upcoming: Band = band === 'morning' ? 'day' : band === 'day' ? 'evening' : 'morning';
  // 낮의 상태 한 줄은 아침에 못 한 사람에게 다시 보이는 것이라 "다음에 나올 것"에 넣지 않는다.
  const names = BY_BAND[upcoming].filter(id => isOn(FEATURE[id]) && !(upcoming === 'day' && id === 'mood')).map(id => NEXT_NAME[id]);
  const when = upcoming === 'morning' ? (band === 'late' ? '아침에는' : '내일 아침에는') : upcoming === 'day' ? '점심때는' : '저녁에는';
  const listed = names.length > 1 ? `${waGwa(names[0]!)} ${names[1]}` : names[0];
  return { title: last ? '오늘은 여기까지' : '지금은 다 했어요', next: listed ? `${when} ${iGa(listed)} 나와요` : null };
}
