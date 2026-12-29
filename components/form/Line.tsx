import { ReactNode, useMemo } from 'react';
import { Control, Controller, FieldPath, FieldValues } from 'react-hook-form';
import { StyleSheet, TextInput, TextInputProps, useWindowDimensions, View } from 'react-native';

import { LucideIcon } from '../../design-system/IconButton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, size, space, textScale, typography } from '../../design-system/tokens';

/** 폼의 한 줄: 왼쪽 아이콘과 그 칸 */
export function Line({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return <View style={styles.line}><LineSide><Icon size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} /></LineSide>{children}</View>;
}

/** 칸 옆에 두는 것. 칸 아래에 글이 붙어도 첫 줄의 가운데에 맞춘다. */
export const LineSide = ({ children }: { children: ReactNode }) => <View style={side.box}>{children}</View>;
const side = StyleSheet.create({ box: { height: size.row, justifyContent: 'center' } });

interface LineInputProps<T extends FieldValues> extends Pick<TextInputProps, 'placeholder' | 'maxLength' | 'multiline' | 'autoFocus' | 'keyboardType' | 'autoCapitalize' | 'autoCorrect' | 'autoComplete' | 'secureTextEntry' | 'onSubmitEditing'> {
  control: Control<T>;
  name: FieldPath<T>;
  /** 칸의 이름. 비었을 때 보이는 글도 따로 주지 않으면 이것을 쓴다. */
  label: string;
  disabled?: boolean;
  /** 제목처럼 크게 쓰는 칸 */
  big?: boolean;
  /** 칸 아래에 늘 두는 조건. 걸리면 까닭이 대신 나온다. */
  hint?: string | undefined;
  testID: string;
}

/** 이보다 낮은 폰(iPhone SE 는 667)에서는 여러 줄 칸을 덜 높게 둔다. 자판이 떠도 그 아래의 저장 단추가 보인다. */
const SMALL_PHONE = 700;

/** 폼 안의 글 한 칸. 확인에서 걸리면 아래에 까닭을 적는다. */
export function LineInput<T extends FieldValues>({ control, name, label, placeholder = label, disabled = false, big = false, multiline = false, hint, testID, ...rest }: LineInputProps<T>) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const small = useWindowDimensions().height < SMALL_PHONE;
  return (
    <Controller
      control={control} name={name}
      render={({ field, fieldState }) => (
        <View style={!big && styles.fill}>
          <TextInput
            {...rest} maxFontSizeMultiplier={textScale.body} testID={testID} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} editable={!disabled}
            placeholder={placeholder} placeholderTextColor={colors.text.muted} accessibilityLabel={label}
            {...(multiline ? { multiline: true, scrollEnabled: false } : { returnKeyType: 'done' as const })}
            style={[big ? styles.big : styles.input, multiline && (small ? styles.tallSmall : styles.tall)]}
          />
          {fieldState.error?.message ? <Text style={styles.error} accessibilityLiveRegion="polite" testID={`${testID}-error`}>{fieldState.error.message}</Text>
            : hint !== undefined ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      )}
    />
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  line:  { flexDirection: 'row', alignItems: 'flex-start', gap: space[3], minHeight: size.row, borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  fill:  { flex: 1 },
  big:   { ...typography.title2, lineHeight: undefined, color: colors.text.primary, minHeight: size.row, paddingVertical: space[2], paddingHorizontal: 0 },
  input: { ...typography.body, lineHeight: undefined, minHeight: size.row, color: colors.text.primary, paddingVertical: space[4], paddingHorizontal: 0 },
  tall:  { minHeight: size.row * 2, textAlignVertical: 'top' },
  tallSmall: { minHeight: size.row * 1.5, textAlignVertical: 'top' },
  error: { ...typography.caption, color: colors.status.danger, paddingBottom: space[3] },
  hint:  { ...typography.caption, color: colors.text.muted, paddingBottom: space[3] },
});
