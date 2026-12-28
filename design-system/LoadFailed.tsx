import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { size, space, typography } from './tokens';

/** 읽기에 실패한 묶음의 자리. 빈 상태와 섞지 않는다. */
export function LoadFailed({ onRetry, message = '불러오지 못했어요', testID = 'load-failed' }: { onRetry?: () => void; message?: string; testID?: string }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.row} testID={testID}>
      <Text style={styles.text}>{message}</Text>
      {onRetry && (
        <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel="다시 시도" style={styles.button} testID={`${testID}-retry`}>
          <Text style={styles.action}>다시 시도</Text>
        </Pressable>
      )}
    </View>
  );
}

/** 저장하지 못했을 때 버튼 위에 두는 한 줄. 입력은 그대로 남긴다. */
export function SaveFailed({ message = '저장하지 못했어요. 다시 눌러 주세요' }: { message?: string }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return <Text style={styles.failed} accessibilityLiveRegion="polite" testID="save-failed">{message}</Text>;
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: size.row, gap: space[3] },
  text:   { ...typography.caption, color: colors.text.muted, flexShrink: 1 },
  button: { minHeight: size.touch, minWidth: size.touch, alignItems: 'flex-end', justifyContent: 'center' },
  action: { ...typography.caption, color: colors.text.primary, textDecorationLine: 'underline' },
  failed: { ...typography.caption, color: colors.status.danger },
});
