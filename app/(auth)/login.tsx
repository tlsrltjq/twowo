import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { useForm } from 'react-hook-form';
import { View } from 'react-native';

import { Line, LineInput } from '../../components/form/Line';
import { PasswordInput } from '../../components/form/PasswordInput';
import { StepBody, StepFrame } from '../../components/start/StepFrame';
import { typedEmail } from '../../components/start/typedEmail';
import { useEnter } from '../../components/start/useEnter';
import { signInWithEmail } from '../../core/auth';
import { LoginInput, loginSchema } from '../../core/auth/schema';
import { Button } from '../../design-system/Button';
import { SaveFailed } from '../../design-system/LoadFailed';

export default function LoginScreen() {
  const { control, handleSubmit, getValues, setValue } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: typedEmail.get(), password: '' }, mode: 'onTouched' });
  const { enter, busy, offline, message } = useEnter('login');

  const submit = handleSubmit(({ email, password }) => { void enter(() => signInWithEmail(email, password)); });
  // 비밀번호를 비우고 떠난다. 남겨 두면 iOS 가 틀린 비밀번호를 저장할지 묻는다.
  const toReset = () => { typedEmail.keep(getValues('email')); setValue('password', ''); router.push('/reset'); };

  return (
    <StepFrame onBack={busy ? undefined : () => router.back()} testID="screen-login">
      <StepBody
        heading="다시 만나서 반가워요"
        footer={
          <>
            {message !== null && <SaveFailed message={message} />}
            <Button testID="btn-login" label="로그인" size="lg" onPress={() => { void submit(); }} loading={busy} disabled={offline} />
            <Button testID="btn-forgot" label="비밀번호를 잊었어요" variant="ghost" onPress={toReset} disabled={busy} />
          </>
        }
      >
        <View>
          <Line icon={Mail}>
            <LineInput control={control} name="email" label="이메일" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" disabled={busy} testID="input-email" />
          </Line>
          <PasswordInput control={control} name="password" disabled={busy} onSubmitEditing={() => { void submit(); }} />
        </View>
      </StepBody>
    </StepFrame>
  );
}
