import { useFeatures } from '../../core/features/useFeatures';
import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { useTodayKST } from '../../core/utils/useToday';
import ChatScreen from '../../features/chat/ChatScreen';
import { MoodCheck, moodLine, subscribeMood } from '../../features/mood-share';

/** 채팅 탭. 머리말에 상대가 오늘 남긴 한 줄을 함께 둔다. */
export default function ChatTab() {
  const coupleId = useAuthStore(s => s.coupleId);
  const { partner } = useMembers();
  const { isOn } = useFeatures();
  const today = useTodayKST();
  const key = coupleId && partner.uid && isOn('mood-share') ? `chat:${coupleId}:mood:${partner.uid}:${today}` : null;
  const { data: mood } = useLive<MoodCheck | null>(key, (next, fail) => subscribeMood(coupleId!, partner.uid, today, next, fail));
  return <ChatScreen status={mood ? moodLine(mood) : null} />;
}
