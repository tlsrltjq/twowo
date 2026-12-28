import { ReactNode, useMemo } from 'react';
import { Control, Controller, FieldPath, FieldValues } from 'react-hook-form';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

import { LucideIcon } from '../../design-system/IconButton';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, size, space, typography } from '../../design-system/tokens';

/** 폼의 한 줄: 왼쪽 아이콘과 그 칸 */
export function Line({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return <View style={styles.line}><View style={styles.icon}><Icon size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} /></View>{children}</View>;
}

interface LineInputProps<T extends FieldValues> extends Pick<TextInputProps, 'placeholder' | 'maxLength' | 'multiline' | 'autoFocus' | 'keyboardType' | 'autoCapitalize' | 'autoCorrect'> {
  control: Control<T>;
  name: FieldPath<T>;
  /** 칸의 이름. 비었을 때 보이는 글도 따로 주지 않으면 이것을 쓴다. */
  label: string;
  disabled?: boolean;
  /** 제목처럼 크게 쓰는 칸 */
  big?: boolean;
  testID: string;
}

/** 폼 안의 글 한 칸. 확인에서 걸리면 아래에 까닭을 적는다. */
export function LineInput<T extends FieldValues>({ control, name, label, placeholder = label, disabled = false, big = false, multiline = false, testID, ...rest }: LineInputProps<T>) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <Controller
      control={control} name={name}
      render={({ field, fieldState }) => (
        <View style={!big && styles.fill}>
          <TextInput
            {...rest} testID={testID} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} editable={!disabled}
            placeholder={placeholder} placeholderTextColor={colors.text.muted} accessibilityLabel={label}
            {...(multiline ? { multiline: true, scrollEnabled: false } : { returnKeyType: 'done' as const })}
            style={[big ? styles.big : styles.input, multiline && styles.tall]}
          />
          {fieldState.error?.message ? <Text style={styles.error} accessibilityLiveRegion="polite" testID={`${testID}-error`}>{fieldState.error.message}</Text> : null}
        </View>
      )}
    />
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  line:  { flexDirection: 'row', alignItems: 'flex-start', gap: space[3], minHeight: size.row, borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  icon:  { height: size.row, justifyContent: 'center' },
  fill:  { flex: 1 },
  big:   { ...typography.title2, lineHeight: undefined, color: colors.text.primary, minHeight: size.row, paddingVertical: space[2] },
  input: { ...typography.body, lineHeight: undefined, minHeight: size.row, color: colors.text.primary, paddingVertical: space[4] },
  tall:  { minHeight: size.row * 2 },
  error: { ...typography.caption, color: colors.status.danger, paddingBottom: space[3] },
});
