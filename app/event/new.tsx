import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { EventForm } from '../../components/event/EventForm';
import { createEvent, newEventId } from '../../core/calendar';
import { eventTypeSchema } from '../../core/calendar/schema';
import { useAuthStore } from '../../core/stores/auth.store';
import { eventDateFromYMD, getTodayKST } from '../../core/utils/date';

/** 새 일정. 캘린더에서 고른 날(day)과 유형(type), 투표 결과의 제목(title)을 받아 채워 둔다. */
export default function NewEventScreen() {
  const { day, type, title } = useLocalSearchParams<{ day?: string; type?: string; title?: string }>();
  const uid = useAuthStore(s => s.user?.uid);
  const coupleId = useAuthStore(s => s.coupleId);
  // 저장을 다시 눌러도 일정이 둘 생기지 않게 ID를 먼저 정해 둔다.
  const [id] = useState(newEventId);
  const [initial] = useState(() => ({
    title: (title ?? '').slice(0, 100), type: eventTypeSchema.catch('date').parse(type), day: /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? day! : getTodayKST(),
    time: null, placeName: '', memo: '', reminders: [],
  }));

  return (
    <EventForm
      heading="새 일정" initial={initial}
      onSave={async v => {
        if (!uid || !coupleId) throw new Error('연결이 끊겼습니다');
        await createEvent({
          coupleId, createdBy: uid, type: v.type, title: v.title, date: eventDateFromYMD(v.day), time: v.time, reminders: v.reminders,
          placeName: v.placeName || undefined, memo: v.memo || undefined,
        }, id);
      }}
    />
  );
}
