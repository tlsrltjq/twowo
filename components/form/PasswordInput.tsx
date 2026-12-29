import { Eye, EyeOff, Lock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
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

/**
 * 적은 것을 보이게 해도 한글 자판으로 바뀌지 않게 한다.
 * Android 는 보이는 동안만 비밀번호용 영문 자판을 부른다(낱말도 추천하지 않는다). 가린 칸에 부르면 적은 것이 드러난다.
 * 가림을 푸는 것과 함께 바꾸면 RN 이 자판 종류를 지워 버려서, 가림이 풀린 다음에 바꾼다.
 */
function useKeyboard(shown: boolean) {
  const [plain, setPlain] = useState(false);
  useEffect(() => { setPlain(shown); }, [shown]);
  if (Platform.OS === 'ios') return 'ascii-capable' as const;
  return shown && plain ? 'visible-password' as const : 'default' as const;
}

/** 비밀번호 칸. 눈 모양을 누르면 적은 것이 보인다. */
export function PasswordInput<T extends FieldValues>({ control, name, label = '비밀번호', hint, fresh = false, disabled = false, autoFocus = false, onSubmitEditing, testID = 'input-password' }: PasswordInputProps<T>) {
  const colors = useColors();
  const [shown, setShown] = useState(false);
  const keyboard = useKeyboard(shown);
  return (
    <Line icon={Lock}>
      <LineInput
        control={control} name={name} label={label} hint={hint} disabled={disabled} autoFocus={autoFocus} secureTextEntry={!shown}
        keyboardType={keyboard} autoCapitalize="none" autoCorrect={false} autoComplete={fresh ? 'off' : 'current-password'} testID={testID}
        {...(onSubmitEditing ? { onSubmitEditing } : {})}
      />
      <LineSide><IconButton icon={shown ? EyeOff : Eye} label={shown ? '비밀번호 가리기' : '비밀번호 보기'} color={colors.text.muted} onPress={() => setShown(v => !v)} testID={`${testID}-show`} /></LineSide>
    </Line>
  );
}
