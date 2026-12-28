import { addDaysYMD, formatDay, toKSTYMD } from '../../core/utils/date';
import type { Message } from './types';

/** 같은 사람이 이 안에 이어서 보낸 말은 한 묶음으로 붙인다 */
const TOGETHER_MS = 5 * 60_000;

/** 말 하나를 그리는 데 필요한 것 */
export interface ChatRow {
  message: Message;
  mine: boolean;
  /** 묶음의 처음과 끝. 시각은 끝에 한 번만 나온다. */
  first: boolean;
  last: boolean;
  /** 이 말 위에 두는 날짜 한 줄 */
  day: string | null;
  /** 상대가 읽은 내 마지막 말 */
  read: boolean;
}

interface Around {
  me: string;
  today: string;
  /** 상대가 마지막으로 읽은 내 말의 시각 */
  readUpTo: Date | null;
  /** 더 불러올 대화가 없다 */
  whole: boolean;
}

const dayOf = (m: Message) => (m.createdAt ? toKSTYMD(m.createdAt) : null);

const together = (a: Message | undefined, b: Message | undefined) =>
  a?.createdAt != null && b?.createdAt != null && a.senderId === b.senderId && dayOf(a) === dayOf(b)
  && Math.abs(a.createdAt.getTime() - b.createdAt.getTime()) < TOGETHER_MS;

/** '오늘' · '어제' · '12월 24일' · '2025년 12월 24일' */
export function dayLabel(ymd: string, today: string): string {
  if (ymd === today) return '오늘';
  return ymd === addDaysYMD(today, -1) ? '어제' : formatDay(ymd, today);
}

const startLabel = (day: string) => `${day}${['오늘', '어제'].includes(day) ? '' : '에'} 대화를 시작했어요`;

/** 최신순 대화를 그릴 줄로 바꾼다. 날짜가 바뀌는 자리, 묶음의 처음과 끝, "읽음"이 붙을 말을 정한다. */
export function buildRows(messages: Message[], { me, today, readUpTo, whole }: Around): ChatRow[] {
  const myLast = messages.find(m => m.senderId === me);
  return messages.map((message, i) => {
    const [newer, older] = [messages[i - 1], messages[i + 1]];
    const ymd = dayOf(message);
    const label = ymd !== null && (!older || dayOf(older) !== ymd) ? dayLabel(ymd, today) : null;
    return {
      message, mine: message.senderId === me,
      first: !together(message, older), last: !together(message, newer),
      day: label !== null && !older && whole ? startLabel(label) : label,
      read: message === myLast && !message.pending && readUpTo !== null && message.createdAt !== null && message.createdAt <= readUpTo,
    };
  });
}
