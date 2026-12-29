import * as Clipboard from 'expo-clipboard';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import type { Invite } from '../../core/couple';
import { timeLeft } from '../../core/couple/timeLeft';
import { useMinute } from '../../core/utils/useToday';
import { Button } from '../../design-system/Button';
import { Skeleton } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { space, typography } from '../../design-system/tokens';

const COPIED_MS = 2_000;

/** 내가 만든 초대 코드와 남은 시간, 복사·보내기. 만드는 중이면 코드 자리에 회색 막대를 둔다. */
export function MyCode({ invite }: { invite: Invite | null }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  useMinute();
  const left = invite && timeLeft(invite.expiresAt);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => { if (invite) setCopied(await Clipboard.setStringAsync(invite.code)); };
  const send = async () => {
    if (!invite) return;
    // 보내기 창을 닫은 것은 실패가 아니다. 열지 못했으면 복사로 보낼 수 있다.
    await Share.share({ message: `둘다좋아 초대 코드: ${invite.code}\n앱에서 이 코드를 넣으면 바로 연결돼요` }).catch(() => {});
  };

  return (
    <View style={styles.box}>
      {!invite ? <Skeleton width="60%" height={typography.display.lineHeight} /> : (
        <Text tight style={[styles.code, !left && styles.expired]} testID="my-code" accessibilityLabel={`초대 코드 ${[...invite.code].join(' ')}`} selectable>{invite.code}</Text>
      )}
      {!invite ? <Skeleton width="30%" height={typography.caption.lineHeight} />
        : <Text style={[styles.left, left?.soon && styles.soon]} testID="code-left">{left ? left.text : '코드가 만료됐어요'}</Text>}
      {(!invite || left) && (
        <>
          <View style={styles.buttons}>
            <View style={styles.half}><Button testID="btn-code-copy" label={copied ? '복사했어요' : '복사'} variant="secondary" onPress={() => { void copy(); }} disabled={!invite} /></View>
            <View style={styles.half}><Button testID="btn-code-send" label="보내기" onPress={() => { void send(); }} disabled={!invite} /></View>
          </View>
          <Text style={styles.note}>상대가 코드를 넣으면 자동으로 넘어가요</Text>
        </>
      )}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  box:     { alignItems: 'center', gap: space[2], paddingTop: space[6] },
  code: {
    ...typography.display, color: colors.text.primary, letterSpacing: space[2],
    // Android 는 글자 사이를 띄운 글의 폭을 모자라게 잴 때가 있다. 폭을 글에 맞추면 마지막 글자가 다음 줄로 떨어져, 줄 전체를 준다.
    ...(Platform.OS === 'android' ? { alignSelf: 'stretch', textAlign: 'center' } : { marginRight: -space[2] }),
  },
  expired: { color: colors.text.muted, opacity: 0.5 },
  left:    { ...typography.caption, color: colors.text.muted },
  soon:    { color: colors.accent.ink },
  buttons: { flexDirection: 'row', gap: space[3], alignSelf: 'stretch', paddingTop: space[5] },
  half:    { flex: 1 },
  note:    { ...typography.caption, color: colors.text.secondary, paddingTop: space[2] },
});
