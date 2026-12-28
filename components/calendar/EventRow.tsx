import { router } from 'expo-router';
import { Camera } from 'lucide-react-native';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { CalendarEvent, eventClock, eventDay } from '../../core/calendar';
import { useMembers } from '../../core/members';
import { pickPhotos } from '../../core/photos/pick';
import { MAX_PHOTOS } from '../../core/storage';
import { weekdayOf } from '../../core/utils/date';
import { Avatar } from '../../design-system/Avatar';
import { IconButton } from '../../design-system/IconButton';
import { Row } from '../../design-system/Row';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, space } from '../../design-system/tokens';
import { typeColor, typeLabel } from '../event/types';
import { handPhotos } from '../event/useEventUploads';

/** '24일 목요일' */
export const shortDay = (ymd: string): string => `${Number(ymd.slice(8))}일 ${weekdayOf(ymd)}요일`;

interface EventRowProps {
  event: CalendarEvent;
  today: string;
  /** 여러 날을 한 목록에 둘 때 날짜를 함께 적는다 */
  showDay?: boolean;
  /** 묶음의 마지막 줄은 아래 선을 긋지 않는다 */
  last?: boolean;
}

/** 일정 한 줄: 유형 점, 제목, 시각과 장소. 데이트가 아니면 만든 사람을, 지난 날인데 사진이 없으면 카메라를 붙인다. */
export function EventRow({ event, today, showDay = false, last = false }: EventRowProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { me, partner } = useMembers();
  const day = eventDay(event);
  const maker = event.type === 'date' ? null : event.createdBy === me.uid ? me : event.createdBy === partner.uid ? partner : null;
  const sub = [showDay && shortDay(day), eventClock(event), event.placeName].filter(Boolean).join(' · ');

  const addPhotos = async () => {
    const photos = await pickPhotos({ limit: MAX_PHOTOS }).catch(() => []);
    if (photos.length === 0) return;
    handPhotos(event.id, photos);
    router.push(`/event/${event.id}`);
  };

  return (
    <View style={[styles.row, !last && styles.line]}>
      <View style={styles.fill}>
        <Row
          testID={`event-${event.id}`} title={event.title} sub={sub} last onPress={() => router.push(`/event/${event.id}`)}
          accessibilityLabel={[typeLabel(event.type), event.title, sub, maker && `${maker.name} 일정`].filter(Boolean).join(', ')}
          left={<View style={[styles.dot, { backgroundColor: typeColor(event.type, colors) }]} />} right={maker ? <Avatar person={maker} size="sm" /> : undefined}
        />
      </View>
      {day < today && event.photoIds.length === 0 && <IconButton icon={Camera} label={`${event.title} 사진 올리기`} color={colors.text.muted} onPress={() => { void addPhotos(); }} testID={`event-${event.id}-photo`} />}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row:  { flexDirection: 'row', alignItems: 'center' },
  line: { borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  fill: { flex: 1 },
  dot:  { width: space[2], height: space[2], borderRadius: radius.pill },
});
