import { Copy, Heart, Pin, PinOff } from 'lucide-react-native';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { LargePhoto } from '../../components/LargePhoto';
import { formatClock, formatDay, toKSTTime, toKSTYMD } from '../../core/utils/date';
import { Sheet } from '../../design-system/Sheet';
import { SheetAction } from '../../design-system/SheetAction';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, space, typography } from '../../design-system/tokens';
import type { Message } from './index';

interface MessageSheetProps {
  /** 고른 말. null 이면 닫혀 있다. */
  message: Message | null;
  /** 고정한 말이 너무 멀어 대화에서 보여 줄 수 없을 때: 자르지 않고 다 보여 준다 */
  whole: boolean;
  from: string;
  today: string;
  hearted: boolean;
  pinned: boolean;
  onClose: () => void;
  onHeart: () => void;
  onCopy: () => void;
  onPin: () => void;
}

/** 말풍선을 길게 눌렀을 때: 그 말과 하트·복사·고정 */
export function MessageSheet({ message, whole, from, today, hearted, pinned, onClose, onHeart, onCopy, onPin }: MessageSheetProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const at = message?.createdAt;
  // 아직 서버에 없는 말에는 하트와 고정을 붙일 수 없다.
  const early = message?.pending === true;
  return (
    <Sheet visible={message !== null} onClose={onClose} testID="message-sheet">
      {message && (
        <>
          <View style={styles.said}>
            <Text style={styles.by}>{[from, at && `${formatDay(toKSTYMD(at), today)} ${formatClock(toKSTTime(at))}`].filter(Boolean).join(' · ')}</Text>
            {whole && message.imageUrl && <LargePhoto source={message.imageUrl} thumb={message.thumb ?? null} style={styles.photo} />}
            <Text style={styles.text} {...(whole ? {} : { numberOfLines: 3 })} testID="message-sheet-text">{message.text || (whole ? '' : '사진')}</Text>
          </View>
          <View>
            <SheetAction testID="btn-heart" icon={Heart} label={hearted ? '하트 거두기' : '하트 남기기'} onPress={onHeart} disabled={early} />
            {message.text !== '' && <SheetAction testID="btn-copy" icon={Copy} label="복사하기" onPress={onCopy} />}
            <SheetAction testID="btn-pin" icon={pinned ? PinOff : Pin} label={pinned ? '고정 풀기' : '위에 고정하기'} onPress={onPin} disabled={early} />
          </View>
        </>
      )}
    </Sheet>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  said:  { gap: space[1] },
  by:    { ...typography.caption, color: colors.text.muted },
  text:  { ...typography.body, color: colors.text.primary },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg, marginTop: space[1] },
});
