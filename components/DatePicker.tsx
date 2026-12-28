import RNDateTimePicker from '@react-native-community/datetimepicker';
import { Platform, StyleSheet } from 'react-native';

import { parseYMD, toLocalYMD } from '../core/utils/date';
import { useColors } from '../design-system/ThemeContext';

interface DatePickerProps {
  /** 'YYYY-MM-DD' */
  value: string;
  onChange: (ymd: string) => void;
  min?: string | undefined;
  max?: string | undefined;
  /** Android 의 달력은 창으로 뜬다. 닫히면 알려 준다. */
  onClose?: () => void;
  testID?: string;
}

/** 달력에서 날짜를 고른다. 선택기는 기기 시간대의 날짜를 돌려주므로 여기서만 바꿔 쓴다. */
export function DatePicker({ value, onChange, min, max, onClose, testID }: DatePickerProps) {
  const colors = useColors();
  return (
    <RNDateTimePicker
      testID={testID} mode="date" locale="ko-KR" value={parseYMD(value)} display={Platform.OS === 'ios' ? 'inline' : 'default'} accentColor={colors.text.primary}
      {...(min ? { minimumDate: parseYMD(min) } : {})} {...(max ? { maximumDate: parseYMD(max) } : {})}
      onValueChange={(_, picked) => {
        if (Platform.OS === 'android') onClose?.();
        onChange(toLocalYMD(picked));
      }}
      onDismiss={() => onClose?.()}
      style={styles.picker}
    />
  );
}

/** iOS 의 선택기는 너비가 정해져 있어, 늘이면 왼쪽으로 치우친다. */
const styles = StyleSheet.create({ picker: { alignSelf: 'center' } });
