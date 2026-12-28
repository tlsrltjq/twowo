import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { View } from 'react-native';

import { Line, LineInput } from '../../components/form/Line';
import { PasswordInput } from '../../components/form/PasswordInput';
import { Consent } from '../../components/start/Consent';
import { StepBody, StepFrame } from '../../components/start/StepFrame';
import { typedEmail } from '../../components/start/typedEmail';
import { useEnter } from '../../components/start/useEnter';
import { signUpWithEmail } from '../../core/auth';
import { authCode } from '../../core/auth/errors';
import { PASSWORD_MIN, SignUpInput, signUpSchema } from '../../core/auth/schema';
import { Button } from '../../design-system/Button';
import { SaveFailed } from '../../design-system/LoadFailed';

/** 시작 흐름 1단계: 이메일, 비밀번호, 약관 동의 */
export default function SignUpScreen() {
  const { control, handleSubmit, getValues, setValue } = useForm<SignUpInput>({ resolver: zodResolver(signUpSchema), defaultValues: { email: typedEmail.get(), password: '' }, mode: 'onTouched' });
  const [agreed, setAgreed] = useState(false);
  const { enter, busy, offline, why, message } = useEnter('signup');
  const taken = authCode(why) === 'auth/email-already-in-use';

  const submit = handleSubmit(({ email, password }) => { void enter(() => signUpWithEmail(email, password)); });
  // 비밀번호를 비우고 떠난다. 남겨 두면 iOS 가 틀린 비밀번호를 저장할지 묻는다.
  const toLogin = () => { typedEmail.keep(getValues('email')); setValue('password', ''); router.replace('/login'); };

  return (
    <StepFrame step={1} onBack={busy ? undefined : () => router.back()} testID="screen-signup">
      <StepBody
        heading="이메일로 시작해요"
        footer={
          <>
            {message !== null && <SaveFailed message={message} />}
            {taken && <Button testID="btn-to-login" label="로그인으로 가기" size="lg" variant="secondary" onPress={toLogin} />}
            <Button testID="btn-signup" label="가입하기" size="lg" onPress={() => { void submit(); }} loading={busy} disabled={offline || !agreed} />
          </>
        }
      >
        <View>
          <Line icon={Mail}>
            <LineInput control={control} name="email" label="이메일" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" disabled={busy} testID="input-email" />
          </Line>
          <PasswordInput control={control} name="password" hint={`${PASSWORD_MIN}자 이상`} fresh disabled={busy} />
        </View>
        <Consent agreed={agreed} onChange={setAgreed} disabled={busy} />
      </StepBody>
    </StepFrame>
  );
}
