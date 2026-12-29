import { CalendarHeart, Camera, Coffee, HandHeart, Image as ImageIcon, MessageCircleHeart, Moon, Smile, Sun, Vote } from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { LucideIcon } from '../../design-system/IconButton';
import { Picture } from '../../design-system/Picture';
import { Row } from '../../design-system/Row';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, scrim, size, white } from '../../design-system/tokens';
import { Todo, TodoId } from '../../features/home/todo';

const ICON: Record<TodoId, LucideIcon> = {
  vote: Vote, gratitude: HandHeart, compliment: MessageCircleHeart, morning: Sun, night: Moon, mood: Smile,
  breakfast: Camera, lunch: Camera, snack: Coffee, dinner: Camera, since: CalendarHeart, cover: ImageIcon,
};

interface TodoRowProps {
  todo: Todo;
  /** 상대가 먼저 올린 끼니의 사진 */
  thumb?: string | null | undefined;
  /** 이 끼니에 내가 올리고 있거나 올리지 못한 사진 */
  upload?: { uri: string; failed: boolean } | undefined;
  /** 인터넷이 끊겨 지금은 할 수 없음 */
  disabled: boolean;
  last: boolean;
  onPress: () => void;
}

export function TodoRow({ todo, thumb, upload, disabled, last, onPress }: TodoRowProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const Icon = ICON[todo.id];
  const picture = upload?.uri ?? thumb;
  const busy = upload !== undefined && !upload.failed;
  return (
    <Row
      testID={`todo-${todo.id}`}
      title={todo.title}
      sub={busy ? '올리는 중이에요' : upload?.failed ? '올리지 못했어요. 다시 눌러 주세요' : todo.sub}
      dot={todo.mine} dim={disabled} last={last}
      onPress={disabled || busy ? undefined : onPress}
      left={
        <View style={styles.box}>
          {picture ? <Picture source={{ uri: picture }} style={styles.box} blurRadius={busy ? 4 : 0} />
            : <Icon size={size.icon.md} color={todo.mine ? colors.accent.ink : colors.text.secondary} strokeWidth={1.8} />}
          {busy && <View style={styles.busy}><ActivityIndicator size="small" color={white} /></View>}
        </View>
      }
    />
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  box:  { width: size.thumb, height: size.thumb, borderRadius: radius.lg, backgroundColor: colors.bg.subtle, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  busy: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: scrim.soft },
});
