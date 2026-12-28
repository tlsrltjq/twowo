import { Eye, EyeOff, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { Control, FieldPath, FieldValues } from 'react-hook-form';
import { Platform } from 'react-native';

import { IconButton } from '../../design-system/IconButton';
import { useColors } from '../../design-system/ThemeContext';
import { Line, LineInput, LineSide } from './Line';

interface PasswordInputProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label?: string;
  /** 칸 아래에 미리 알리는 조건 */
  hint?: string;
  /** 새로 정하는 비밀번호. 휴대폰에 저장해 둔 것을 채우라고 권하지 않는다. */
  fresh?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  onSubmitEditing?: () => void;
  testID?: string;
}

/** 적은 것을 보이게 해도 한글 자판으로 바뀌지 않게 한다. */
const KEYBOARD = Platform.OS === 'ios' ? 'ascii-capable' : 'default';

/** 비밀번호 칸. 눈 모양을 누르면 적은 것이 보인다. */
export function PasswordInput<T extends FieldValues>({ control, name, label = '비밀번호', hint, fresh = false, disabled = false, autoFocus = false, onSubmitEditing, testID = 'input-password' }: PasswordInputProps<T>) {
  const colors = useColors();
  const [shown, setShown] = useState(false);
  return (
    <Line icon={Lock}>
      <LineInput
        control={control} name={name} label={label} hint={hint} disabled={disabled} autoFocus={autoFocus} secureTextEntry={!shown}
        keyboardType={KEYBOARD} autoCapitalize="none" autoCorrect={false} autoComplete={fresh ? 'off' : 'current-password'} testID={testID}
        {...(onSubmitEditing ? { onSubmitEditing } : {})}
      />
      <LineSide><IconButton icon={shown ? EyeOff : Eye} label={shown ? '비밀번호 가리기' : '비밀번호 보기'} color={colors.text.muted} onPress={() => setShown(v => !v)} testID={`${testID}-show`} /></LineSide>
    </Line>
  );
}
