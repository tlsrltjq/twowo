import { Platform, StyleSheet, Switch } from 'react-native';

import { haptic } from './haptics';
import { useColors } from './ThemeContext';
import { white } from './tokens';

interface ToggleProps {
  value: boolean;
  onChange: (value: boolean) => void;
  /** 화면을 소리로 읽을 때의 이름 */
  label: string;
  disabled?: boolean;
  testID?: string;
}

/**
 * 켜고 끄는 스위치. 포인트 색은 쓰지 않는다. iOS 의 손잡이 색은 바꾸지 않는다(iOS 26이 재사용한 스위치에서 색을 잃는다).
 * Android 는 손잡이가 시스템 색으로 나와, 켠 바탕에 묻히지 않게 iOS 처럼 흰색으로 정한다.
 * ios_backgroundColor 도 주지 않는다. iOS 가 그 위에 한 겹을 더 칠해, 어두운 화면에서 꺼진 것이 켜진 것만큼 밝아진다.
 */
export function Toggle({ value, onChange, label, disabled = false, testID }: ToggleProps) {
  const colors = useColors();
  return (
    <Switch
      testID={testID} value={value} disabled={disabled} accessibilityLabel={label} style={styles.center}
      onValueChange={next => { haptic.select(); onChange(next); }}
      trackColor={{ false: colors.toggle.off, true: colors.toggle.on }}
      {...(Platform.OS === 'android' && { thumbColor: white })}
    />
  );
}

/** RN 스위치는 기본값이 위쪽 정렬이라 옆 글자와 어긋난다. */
const styles = StyleSheet.create({ center: { alignSelf: 'center' } });
