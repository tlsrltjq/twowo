import { ArrowUp } from 'lucide-react-native';
import { ReactNode, useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { hairline, radius, size, space, typography } from './tokens';

interface ComposerProps {
  value: string;
  onChange: (text: string) => void;
  onSubmit: () => void;
  placeholder: string;
  maxLength: number;
  /** 보내기 버튼의 이름 */
  submitLabel: string;
  busy?: boolean;
  /** 보내지 못했을 때 입력 위에 두는 한 줄. 입력은 지우지 않는다. */
  failed?: string | null | undefined;
  /** 고치는 중일 때 왼쪽의 그만두기 */
  onCancel?: (() => void) | undefined;
  /** 입력 위에 두는 칩 같은 것 */
  above?: ReactNode;
  autoFocus?: boolean;
  testID?: string;
}

/** 화면 아래에 고정하는 한 줄 입력. 화면은 이 위를 KeyboardAvoidingView 로 감싼다. */
export function Composer({ value, onChange, onSubmit, placeholder, maxLength, submitLabel, busy = false, failed, onCancel, above, autoFocus = false, testID = 'composer' }: ComposerProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const ready = value.trim().length > 0 && !busy;

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, space[3]) }]}>
      {above}
      {failed ? <Text style={styles.failed} accessibilityLiveRegion="polite" testID={`${testID}-failed`}>{failed}</Text> : null}
      <View style={styles.row}>
        {onCancel && (
          <Pressable onPress={onCancel} disabled={busy} accessibilityRole="button" style={styles.cancel} testID={`${testID}-cancel`}>
            <Text style={styles.cancelText}>그만두기</Text>
          </Pressable>
        )}
        <TextInput
          testID={`${testID}-input`}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.text.muted}
          accessibilityLabel={placeholder}
          maxLength={maxLength}
          multiline
          editable={!busy}
          autoFocus={autoFocus}
          style={styles.input}
        />
        <Pressable
          testID={`${testID}-send`} onPress={onSubmit} disabled={!ready} accessibilityRole="button" accessibilityLabel={submitLabel} accessibilityState={{ disabled: !ready, busy }}
          style={styles.sendArea}
        >
          <View style={[styles.send, !ready && !busy && styles.sendOff]}>
            {busy ? <ActivityIndicator size="small" color={colors.text.inverse} /> : <ArrowUp size={size.icon.md} color={ready ? colors.text.inverse : colors.text.muted} strokeWidth={2} />}
          </View>
        </Pressable>
      </View>
      {value.length > maxLength * 0.8 && <Text style={styles.count}>{value.length}/{maxLength}</Text>}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  wrap:       { borderTopWidth: hairline, borderTopColor: colors.border.subtle, backgroundColor: colors.bg.base, paddingTop: space[2], paddingHorizontal: space[4], gap: space[2] },
  row:        { flexDirection: 'row', alignItems: 'flex-end', gap: space[1] },
  input:      { ...typography.body, lineHeight: undefined, flex: 1, minHeight: size.touch, maxHeight: size.touch * 2.5, color: colors.text.primary, backgroundColor: colors.bg.subtle, borderRadius: radius.xl, paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[3] },
  sendArea:   { width: size.touch, height: size.touch, alignItems: 'flex-end', justifyContent: 'center' },
  send:       { width: size.avatar.md + space[1], height: size.avatar.md + space[1], borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent.primary },
  sendOff:    { backgroundColor: colors.bg.subtle },
  cancel:     { minHeight: size.touch, justifyContent: 'center', paddingRight: space[2] },
  cancelText: { ...typography.caption, color: colors.text.secondary },
  failed:     { ...typography.caption, color: colors.status.danger },
  count:      { ...typography.tiny, color: colors.text.muted, alignSelf: 'flex-end' },
});
