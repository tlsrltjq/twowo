import { useCallback, useMemo } from 'react';

import { useFeatures } from '../../core/features/useFeatures';
import { Live, useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { useHourKST, useTodayKST } from '../../core/utils/useToday';
import { Compliment, subscribeUnreadCompliments } from '../../features/compliment-jar';
import { FoodLog, subscribeFoodDay } from '../../features/daily-food';
import { GratitudeEntry, subscribeGratitude } from '../../features/daily-gratitude';
import { subscribeOpenRound, VoteSession } from '../../features/date-decision';
import { bandAt, Both, doneText, pickTodos, Todo, TodoInput } from '../../features/home/todo';
import { MoodCheck, subscribeMood } from '../../features/mood-share';
import { greetingDate, MessageType, NightMessage, subscribeGreetings } from '../../features/night-message';

export interface TodosState {
  items: Todo[];
  /** 다 끝냈을 때의 문구. 할 것이 남았거나 읽지 못한 것이 있으면 null */
  done: { title: string; next: string | null } | null;
  loading: boolean;
  /** 일부라도 읽지 못했다. 읽은 것은 items 에 그대로 있다. */
  failed: boolean;
  retry: () => void;
  myMood: Live<MoodCheck | null>;
  partnerMood: Live<MoodCheck | null>;
  /** 오늘의 밥. 상대가 먼저 올린 끼니에 그 사진을 붙이는 데 쓴다. */
  food: FoodLog[];
  /** 오늘 그 시(時)에 할 것이 남아 있을지. 아직 모르거나 읽지 못했으면 null */
  leftAt: (hour: number) => boolean | null;
}

/** 끝낸 것으로 쳐서 목록에서 뺀다. 읽지 못한 것과 꺼 둔 기능에 쓴다. */
const SKIP: Both = { me: true, partner: false };
/** 아직 때가 아니라 읽지 않는 것. 그때가 되면 할 것이다. */
const OPEN: Both = { me: false, partner: false };

/** 여러 기능의 오늘 상태를 모아 "오늘 할 것"을 고른다 */
export function useTodos(): TodosState {
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner, couple, loading: membersLoading, error: membersFailed, retry: retryMembers } = useMembers();
  const { isOn, ready } = useFeatures();
  const today = useTodayKST();
  const hour = useHourKST();
  const band = bandAt(hour);
  const id = coupleId && me.uid && partner.uid ? coupleId : null;
  /** 켜 둔 기능만 구독한다. 무엇을 껐는지 읽는 동안에는 모두 함께 읽기 시작한다. 그것을 기다렸다 읽으면 앱을 켤 때마다 그만큼 늦게 보인다. */
  const key = (featureId: string, name: string) => (id && isOn(featureId) ? `today:${id}:${name}` : null);

  const myMood = useLive<MoodCheck | null>(id && `today:${id}:mood:${me.uid}:${today}`, (next, fail) => subscribeMood(id!, me.uid, today, next, fail));
  const partnerMood = useLive<MoodCheck | null>(id && `today:${id}:mood:${partner.uid}:${today}`, (next, fail) => subscribeMood(id!, partner.uid, today, next, fail));
  const myThanks = useLive<GratitudeEntry | null>(key('daily-gratitude', `thanks:${me.uid}:${today}`), (next, fail) => subscribeGratitude(id!, me.uid, today, next, fail));
  const theirThanks = useLive<GratitudeEntry | null>(key('daily-gratitude', `thanks:${partner.uid}:${today}`), (next, fail) => subscribeGratitude(id!, partner.uid, today, next, fail));
  const greeting: MessageType | null = band === 'day' ? null : band === 'morning' ? 'morning' : 'night';
  const greetingDay = greeting && greetingDate(greeting);
  const greetings = useLive<Record<string, NightMessage>>(greeting && key('night-message', `${greeting}:${greetingDay}`), (next, fail) => subscribeGreetings(id!, greeting!, greetingDay!, next, fail));
  const food = useLive<FoodLog[]>(band === 'late' ? null : key('daily-food', `food:${today}`), (next, fail) => subscribeFoodDay(id!, today, next, fail));
  const round = useLive<VoteSession | null>(key('date-decision', 'vote'), (next, fail) => subscribeOpenRound(id!, next, fail));
  const unread = useLive<Compliment[]>(key('compliment-jar', 'unread'), (next, fail) => subscribeUnreadCompliments(id!, me.uid, next, fail));

  const needed = [
    myMood, partnerMood,
    ...(isOn('daily-gratitude') ? [myThanks, theirThanks] : []),
    ...(greeting && isOn('night-message') ? [greetings] : []),
    ...(band !== 'late' && isOn('daily-food') ? [food] : []),
    ...(isOn('date-decision') ? [round] : []),
    ...(isOn('compliment-jar') ? [unread] : []),
  ];
  const failed = membersFailed || needed.some(l => l.failed);
  const loading = membersLoading || (!membersFailed && (!id || !ready || needed.some(l => l.data === undefined && !l.failed)));

  const input = useMemo((): TodoInput | null => {
    if (loading || membersFailed) return null;
    const both = (mine: Live<unknown>, theirs: Live<unknown>): Both =>
      mine.data === undefined || theirs.data === undefined ? SKIP : { me: Boolean(mine.data), partner: Boolean(theirs.data) };
    const byUid = (has: ((uid: string) => boolean) | null): Both => (has ? { me: has(me.uid), partner: has(partner.uid) } : SKIP);
    const greeted = byUid(greetings.data ? uid => Boolean(greetings.data![uid]) : null);
    const meal = (type: FoodLog['mealType']) => byUid(food.data ? uid => food.data!.some(l => l.userId === uid && l.mealType === type) : null);
    return {
      hour, partnerName: partner.name, isOn,
      vote: round.data ? { me: me.uid in round.data.choices, partner: partner.uid in round.data.choices } : null,
      gratitude: both(myThanks, theirThanks), unreadCompliments: unread.data?.length ?? 0,
      morning: greeting === 'morning' ? greeted : SKIP, night: greeting === 'night' ? greeted : SKIP,
      mood: both(myMood, partnerMood),
      meals: { breakfast: meal('breakfast'), lunch: meal('lunch'), snack: meal('snack'), dinner: meal('dinner') },
      hasSince: Boolean(couple?.anniversaryDate), hasCover: Boolean(couple?.coverPhoto),
    };
  }, [loading, membersFailed, hour, greeting, isOn, me.uid, partner.uid, partner.name, couple, round.data, myThanks, theirThanks, unread.data, greetings.data, myMood, partnerMood, food.data]);

  const items = useMemo(() => (input ? pickTodos(input) : []), [input]);

  // 사귄 날과 커버는 매일 하는 것이 아니라 알림에서 뺀다.
  const leftAt = useCallback((at: number) => (input && !failed ? pickTodos({
    ...input, hour: at, hasSince: true, hasCover: true,
    morning: greeting === 'morning' ? input.morning : OPEN, night: greeting === 'night' ? input.night : OPEN,
    ...(band === 'late' ? { meals: { breakfast: OPEN, lunch: OPEN, snack: OPEN, dinner: OPEN } } : {}),
  }).length > 0 : null), [input, failed, greeting, band]);

  return {
    items, loading, failed, myMood, food: food.data ?? [], leftAt,
    // 상대가 누구인지 모르면 상대의 한 줄도 읽지 못한 것이다.
    partnerMood: membersFailed ? { data: undefined, failed: true, retry: retryMembers } : partnerMood,
    done: !loading && !failed && items.length === 0 ? doneText(hour, isOn) : null,
    retry: () => { if (membersFailed) retryMembers(); needed.forEach(l => { if (l.failed) l.retry(); }); },
  };
}
