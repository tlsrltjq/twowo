import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Line, LineInput } from '../../components/form/Line';
import { StepBody, StepFrame } from '../../components/start/StepFrame';
import { typedEmail } from '../../components/start/typedEmail';
import { useSubmit } from '../../components/useSubmit';
import { sendPasswordReset } from '../../core/auth';
import { authMessage } from '../../core/auth/errors';
import { ResetInput, resetSchema } from '../../core/auth/schema';
import { useOffline } from '../../core/utils/useOffline';
import { Button } from '../../design-system/Button';
import { SaveFailed } from '../../design-system/LoadFailed';

/** 비밀번호를 다시 정하는 메일을 보낸다. 가입한 이메일인지는 알려 주지 않는다. */
export default function ResetScreen() {
  const { control, handleSubmit } = useForm<ResetInput>({ resolver: zodResolver(resetSchema), defaultValues: { email: typedEmail.get() }, mode: 'onTouched' });
  const offline = useOffline();
  const { submit: send, busy, why } = useSubmit('reset');
  const [sent, setSent] = useState(false);
  const message = offline ? '인터넷 연결을 확인해 주세요' : why ? authMessage(why) : null;

  const submit = handleSubmit(({ email }) => { typedEmail.keep(email); void send(() => sendPasswordReset(email), () => setSent(true)); });

  return (
    <StepFrame onBack={busy ? undefined : () => router.back()} testID="screen-reset">
      {sent ? (
        <StepBody
          heading="메일을 보냈어요" sub="메일함을 확인해 주세요. 메일의 링크에서 새 비밀번호를 정하면 돼요."
          footer={<Button testID="btn-reset-done" label="로그인으로 돌아가기" size="lg" onPress={() => router.back()} />}
        />
      ) : (
        <StepBody
          heading="비밀번호를 다시 정해요" sub="가입한 이메일로 링크를 보내 드려요."
          footer={
            <>
              {message !== null && <SaveFailed message={message} />}
              <Button testID="btn-reset" label="메일 보내기" size="lg" onPress={() => { void submit(); }} loading={busy} disabled={offline} />
            </>
          }
        >
          <Line icon={Mail}>
            <LineInput control={control} name="email" label="이메일" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" disabled={busy} testID="input-email" />
          </Line>
        </StepBody>
      )}
    </StepFrame>
  );
}
