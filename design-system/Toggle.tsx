import { StyleSheet, Switch } from 'react-native';

import { haptic } from './haptics';
import { useColors } from './ThemeContext';

interface ToggleProps {
  value: boolean;
  onChange: (value: boolean) => void;
  /** 화면을 소리로 읽을 때의 이름 */
  label: string;
  disabled?: boolean;
  testID?: string;
}

/** 켜고 끄는 스위치. 포인트 색은 쓰지 않는다. 손잡이 색은 바꾸지 않는다(iOS 26이 재사용한 스위치에서 색을 잃는다). */
export function Toggle({ value, onChange, label, disabled = false, testID }: ToggleProps) {
  const colors = useColors();
  return (
    <Switch
      testID={testID} value={value} disabled={disabled} accessibilityLabel={label} style={styles.center}
      onValueChange={next => { haptic.select(); onChange(next); }}
      trackColor={{ false: colors.toggle.off, true: colors.toggle.on }} ios_backgroundColor={colors.toggle.off}
    />
  );
}

/** RN 스위치는 기본값이 위쪽 정렬이라 옆 글자와 어긋난다. */
const styles = StyleSheet.create({ center: { alignSelf: 'center' } });
