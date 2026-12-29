import { memo, useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { PhotoImage } from '../../core/photos/PhotoImage';
import { formatClock, toKSTTime } from '../../core/utils/date';
import { Picture } from '../../design-system/Picture';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography } from '../../design-system/tokens';
import { HEART, Message } from './index';
import type { ChatRow } from './rows';
import type { Outgoing } from './useOutbox';

const LATER = '연결되면 보낼게요';
/** 소리로 읽을 때는 길게 누르는 대신 동작 목록에서 고른다 */
const MENU = [{ name: 'menu', label: '하트, 복사, 고정' }];

interface MessageRowProps {
  row: ChatRow;
  /** 상대의 이름. 화면에는 없고 소리로 읽을 때 쓴다. */
  name: string;
  offline: boolean;
  /** 고정한 말로 막 옮겨 왔다 */
  lit: boolean;
  onMenu: (message: Message) => void;
  onPhoto: (id: string) => void;
}

/** 대화의 말 하나. 날짜는 위에, 시각과 "읽음"은 묶음 끝에만 둔다. */
export const MessageRow = memo(function MessageRow({ row, name, offline, lit, onMenu, onPhoto }: MessageRowProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { message: m, mine, first, last, day, read } = row;
  const when = m.createdAt ? formatClock(toKSTTime(m.createdAt)) : '';
  const foot = m.pending && offline ? LATER : [read && '읽음', when].filter(Boolean).join(' · ');
  const spoken = [mine ? '나' : name, m.text || '사진', when, m.hearts.length > 0 && '하트'].filter(Boolean).join(', ');

  return (
    <View style={first && styles.apart}>
      {day && <Text style={styles.day} testID={`day-${m.id}`}>{day}</Text>}
      <View style={[styles.side, mine && styles.right]}>
        <Pressable
          testID={`message-${m.id}`}
          onPress={m.imageUrl ? () => onPhoto(m.id) : undefined}
          onLongPress={() => onMenu(m)} delayLongPress={300} hitSlop={space[1] / 2}
          accessibilityRole={m.imageUrl ? 'button' : 'text'} accessibilityLabel={spoken}
          accessibilityActions={MENU} onAccessibilityAction={() => onMenu(m)}
          style={({ pressed }) => [
            styles.body, m.hearts.length > 0 && styles.hearted, lit && styles.lit, (m.pending || pressed) && styles.faint,
            !m.imageUrl && [styles.bubble, mine ? styles.mine : styles.theirs],
          ]}
        >
          {!m.imageUrl ? <Text style={[styles.text, mine && styles.mineText]}>{m.text}</Text>
            : m.thumb ? <Picture source={{ uri: m.thumb }} style={styles.photo} testID={`photo-${m.id}`} />
            : <PhotoImage source={m.imageUrl} style={styles.photo} />}
          {m.hearts.length > 0 && (
            <View style={[styles.hearts, mine ? styles.heartsLeft : styles.heartsRight]} testID={`hearts-${m.id}`}>
              <Text style={styles.heart} allowFontScaling={false}>{HEART.repeat(m.hearts.length)}</Text>
            </View>
          )}
        </Pressable>
        {last && foot !== '' && <Text style={styles.foot} testID={`foot-${m.id}`}>{foot}</Text>}
      </View>
    </View>
  );
});

/** 아직 대화에 오르지 않은 내 것: 보내지 못한 말, 올리는 중이거나 기다리는 사진 */
export const OutgoingRow = memo(function OutgoingRow({ item, first, last, onResend, onDrop }: { item: Outgoing; first: boolean; last: boolean; onResend: (item: Outgoing) => void; onDrop: (id: string) => void }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={[styles.side, styles.right, first && styles.apart]} testID={`outgoing-${item.id}`}>
      {item.kind === 'text' ? (
        <View style={[styles.body, styles.bubble, styles.mine, styles.faint]}><Text style={[styles.text, styles.mineText]}>{item.text}</Text></View>
      ) : (
        <View accessibilityLabel={item.status === 'sending' ? '사진을 올리고 있어요' : '사진'}>
          <Picture source={{ uri: item.photo.uri }} style={[styles.photo, styles.faint]} />
          {item.status === 'sending' && <View style={styles.center}><ActivityIndicator color={colors.text.primary} /></View>}
        </View>
      )}
      {item.status === 'waiting' && last && <Text style={styles.foot}>{LATER}</Text>}
      {item.status === 'failed' && (
        <View style={styles.failed}>
          <Text style={styles.foot}>보내지 못했어요</Text>
          <Pressable testID="btn-resend" onPress={() => onResend(item)} accessibilityRole="button" style={styles.link}><Text style={styles.linkText}>다시 보내기</Text></Pressable>
          <Pressable testID="btn-drop" onPress={() => onDrop(item.id)} accessibilityRole="button" style={styles.link}><Text style={styles.linkText}>지우기</Text></Pressable>
        </View>
      )}
    </View>
  );
});

const makeStyles = (colors: Colors) => StyleSheet.create({
  apart:       { paddingTop: space[3] },
  day:         { ...typography.tiny, color: colors.text.muted, textAlign: 'center', paddingVertical: space[3] },
  side:        { alignItems: 'flex-start', paddingTop: space[1] / 2, gap: space[1] },
  right:       { alignItems: 'flex-end' },
  body:        { maxWidth: '78%', borderRadius: radius.xl },
  bubble:      { paddingHorizontal: space[4] - space[1] / 2, paddingVertical: space[2] + 1 },
  mine:        { backgroundColor: colors.text.primary },
  theirs:      { backgroundColor: colors.bg.subtle },
  text:        { ...typography.body, color: colors.text.primary },
  mineText:    { color: colors.text.inverse },
  photo:       { width: size.chatPhoto, height: size.chatPhoto * 0.75, borderRadius: radius.xl, backgroundColor: colors.bg.subtle },
  faint:       { opacity: 0.5 },
  lit:         { outlineWidth: 2, outlineOffset: 2, outlineColor: colors.accent.primary },
  foot:        { ...typography.tiny, color: colors.text.muted, paddingHorizontal: space[1] },
  // 하트는 말풍선 아래쪽 안쪽 모서리에 반쯤 걸친다. 걸친 만큼 아래를 비운다.
  hearted:     { marginBottom: space[3] },
  hearts:      { position: 'absolute', bottom: -space[3], backgroundColor: colors.bg.base, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.border.strong, paddingHorizontal: space[1] + 2, paddingVertical: 1 },
  heartsLeft:  { left: space[2] },
  heartsRight: { right: space[2] },
  heart:       { ...typography.tiny },
  center:      { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  failed:      { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  link:        { minHeight: size.touch, justifyContent: 'center', paddingHorizontal: space[1] },
  linkText:    { ...typography.caption, color: colors.text.primary, textDecorationLine: 'underline' },
});
