import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PasswordInput } from '../../components/form/PasswordInput';
import { LinkText } from '../../components/settings/LinkText';
import { useCloseWhenDone } from '../../components/useCloseWhenDone';
import { useSubmit } from '../../components/useSubmit';
import { changePassword, sendPasswordReset } from '../../core/auth';
import { authMessage, isWrongPassword } from '../../core/auth/errors';
import { PASSWORD_MIN, PasswordInput as Values, passwordSchema } from '../../core/auth/schema';
import { useAuthStore } from '../../core/stores/auth.store';
import { useOffline } from '../../core/utils/useOffline';
import { FormScroll } from '../../design-system/FormScroll';
import { HeaderButton } from '../../design-system/HeaderButton';
import { SaveFailed } from '../../design-system/LoadFailed';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { space } from '../../design-system/tokens';

const CHANGED = '비밀번호를 바꿨어요';

export default function PasswordScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const email = useAuthStore(s => s.user?.email);
  const offline = useOffline();
  const { control, handleSubmit, watch } = useForm<Values>({ resolver: zodResolver(passwordSchema), defaultValues: { current: '', next: '' }, mode: 'onTouched' });
  const change = useSubmit('password');
  const mail = useSubmit('password-mail');
  const busy = change.busy || mail.busy;
  const close = useCloseWhenDone();

  const submit = handleSubmit(({ current, next }) => { mail.clear(); void change.submit(() => changePassword(current, next), () => { Alert.alert(CHANGED); close(); }); });
  const forgot = () => {
    if (!email) return;
    change.clear();
    void mail.submit(() => sendPasswordReset(email), () => Alert.alert('메일을 보냈어요', '메일함을 확인해 주세요. 메일의 링크에서 새 비밀번호를 정하면 돼요.'));
  };
  const why = change.why ?? mail.why;
  const message = isWrongPassword(why) ? '지금 비밀번호가 맞지 않아요' : why ? authMessage(why) : null;

  return (
    <SafeAreaView style={styles.screen} edges={['top']} testID="screen-password">
      <ScreenHeader
        title="비밀번호 바꾸기" onBack={busy ? undefined : () => router.back()}
        right={<HeaderButton testID="btn-password-save" label="저장" onPress={() => { void submit(); }} busy={change.busy} disabled={offline || busy || !watch('current') || !watch('next')} />}
      />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FormScroll contentStyle={styles.body}>
          {message !== null && <SaveFailed message={message} />}
          <View>
            <PasswordInput control={control} name="current" label="지금 비밀번호" disabled={busy} autoFocus testID="input-current-password" />
            <PasswordInput control={control} name="next" label="새 비밀번호" hint={`${PASSWORD_MIN}자 이상`} fresh disabled={busy} testID="input-new-password" />
          </View>
          <LinkText testID="btn-forgot" label="지금 비밀번호를 잊었어요" onPress={forgot} disabled={offline || busy} />
        </FormScroll>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.base },
  fill:   { flex: 1 },
  body:   { paddingHorizontal: space[5], paddingBottom: space[10], gap: space[3] },
});
