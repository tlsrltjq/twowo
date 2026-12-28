import RNDateTimePicker from '@react-native-community/datetimepicker';
import { Platform, StyleSheet } from 'react-native';

import { useColors } from '../design-system/ThemeContext';

interface TimePickerProps {
  /** 'HH:mm' */
  value: string;
  onChange: (time: string) => void;
  /** Android 의 시계는 창으로 뜬다. 닫히면 알려 준다. */
  onClose?: () => void;
  testID?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 시각을 5분 단위로 고른다. 고른 값은 기기 시간대와 무관한 'HH:mm' 이다. */
export function TimePicker({ value, onChange, onClose, testID }: TimePickerProps) {
  const colors = useColors();
  const [hour = 0, minute = 0] = value.split(':').map(Number);
  return (
    <RNDateTimePicker
      testID={testID} mode="time" locale="ko-KR" minuteInterval={5} value={new Date(2026, 0, 1, hour, minute)}
      display={Platform.OS === 'ios' ? 'spinner' : 'default'} textColor={colors.text.primary}
      onValueChange={(_, picked) => {
        if (Platform.OS === 'android') onClose?.();
        onChange(`${pad(picked.getHours())}:${pad(picked.getMinutes())}`);
      }}
      onDismiss={() => onClose?.()}
      style={styles.picker}
    />
  );
}

/** iOS 의 선택기는 너비가 정해져 있어, 늘이면 왼쪽으로 치우친다. */
const styles = StyleSheet.create({ picker: { alignSelf: 'center' } });
