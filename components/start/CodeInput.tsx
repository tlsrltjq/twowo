import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { CODE_LENGTH, readCode } from '../../core/couple/generateCode';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, size, space, typography } from '../../design-system/tokens';

interface CodeInputProps {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  testID: string;
}

/**
 * 여섯 칸짜리 코드 입력. 칸은 그림이고, 실제로 쓰는 곳은 그 위에 덮인 글 한 칸이라 통째로 붙여 넣을 수 있다.
 * 확인하는 동안에도 잠그지 않고 적는 것만 무시한다. 잠그면 자판이 닫혀, 틀렸을 때 칸을 다시 눌러야 한다.
 */
export function CodeInput({ value, onChange, disabled = false, testID }: CodeInputProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.row}>
      {Array.from({ length: CODE_LENGTH }, (_, i) => (
        <View key={i} style={[styles.cell, focused && i === Math.min(value.length, CODE_LENGTH - 1) && styles.now]} importantForAccessibility="no" accessibilityElementsHidden>
          <Text tight style={[styles.char, disabled && styles.dim]}>{value[i] ?? ''}</Text>
        </View>
      ))}
      <TextInput
        testID={testID} value={value} onChangeText={text => { if (!disabled) onChange(readCode(text)); }} autoFocus caretHidden
        autoCapitalize="characters" autoCorrect={false} autoComplete="off" keyboardType="ascii-capable" accessibilityLabel={`받은 코드 ${CODE_LENGTH}자`}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={styles.input}
      />
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row:   { flexDirection: 'row', gap: space[2] },
  cell:  { flex: 1, height: size.row, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border.strong, alignItems: 'center', justifyContent: 'center' },
  now:   { borderColor: colors.text.primary },
  char:  { ...typography.title1, color: colors.text.primary },
  dim:   { color: colors.text.muted },
  // 투명하게(opacity 0) 두면 iOS 가 눌러도 받지 않는다. 글자만 보이지 않게 한다.
  input: { ...StyleSheet.absoluteFill, color: 'transparent' },
});
