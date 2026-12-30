import { usePreventRemove } from 'expo-router/react-navigation';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { PasswordInput } from '../../components/form/PasswordInput';
import { goBack } from '../../components/goBack';
import { Facts } from '../../components/settings/Facts';
import { LinkText } from '../../components/settings/LinkText';
import { useExportRecords } from '../../components/useExportRecords';
import { useSignOut } from '../../components/useSignOut';
import { useSubmit } from '../../components/useSubmit';
import { authCode, isWrongPassword } from '../../core/auth/errors';
import { removeAccount } from '../../core/auth/session';
import { useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { showAlert } from '../../core/utils/alert';
import { iGa, waGwa } from '../../core/utils/josa';
import { useOffline } from '../../core/utils/useOffline';
import { AboveKeyboard } from '../../design-system/AboveKeyboard';
import { Button } from '../../design-system/Button';
import { FormScroll } from '../../design-system/FormScroll';
import { haptic } from '../../design-system/haptics';
import { SaveFailed } from '../../design-system/LoadFailed';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { space, typography } from '../../design-system/tokens';

const messageOf = (why: unknown) =>
  isWrongPassword(why) ? '비밀번호가 맞지 않아요' : authCode(why) === 'auth/too-many-requests' ? '잠시 뒤에 다시 해 주세요' : '지우지 못했어요. 다시 해 주세요';

/** 계정 삭제. 지우다 만 계정으로 들어오면 마저 지우는 화면이 된다. */
export default function DeleteAccountScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const pending = useAuthStore(s => s.accountDeletionPending);
  const connected = useAuthStore(s => s.coupleId !== null);
  const { partner } = useMembers();
  const offline = useOffline();
  const signOut = useSignOut();
  const { exporting, exportRecords } = useExportRecords();
  const { control, watch } = useForm({ defaultValues: { password: '' } });
  const password = watch('password');
  const { submit, busy, why } = useSubmit('delete-account', { quiet: true, patient: true });
  usePreventRemove(busy, () => {});

  const remove = () => { haptic.warning(); void submit(() => removeAccount(password), () => showAlert('계정을 지웠어요')); };
  const them = connected ? partner.name : '상대';

  return (
    <SafeArea style={styles.screen} testID="screen-delete-account">
      <ScreenHeader title="계정 삭제" onBack={busy || pending ? undefined : goBack} />
      <AboveKeyboard style={styles.fill}>
        <FormScroll style={styles.fill} contentStyle={styles.body}>
          {pending ? (
            <View style={styles.texts}>
              <Text style={styles.heading} accessibilityRole="header">계정을 마저 지워 주세요</Text>
              <Text style={styles.lead}>연결과 프로필은 정리됐어요. 비밀번호를 적으면 남은 것까지 모두 지워요.</Text>
            </View>
          ) : (
            <>
              <Facts title="지워지는 것" items={[
                '로그인 계정과 프로필', '내가 올린 사진', '내가 적은 글과 일정, 채팅', ...(connected ? [`${waGwa(partner.name)}의 연결`] : []),
              ]} />
              <Facts title="남는 것" items={[
                `${iGa(them)} 올린 사진과 적은 글. 연결이 끊겨 앱에서는 볼 수 없어요`, '함께 만든 투표 결과와 빙고판', '같은 계정으로 다시 들어오지 못하게 막는 표시',
              ]} />
              <Text style={styles.warn}>지운 뒤에는 되돌릴 수 없어요.</Text>
              {connected && <LinkText testID="btn-export-records" label={exporting ? '기록을 모으고 있어요' : '지우기 전에 기록을 파일로 저장하기'} onPress={() => { void exportRecords(); }} disabled={offline || exporting || busy} />}
            </>
          )}
          <PasswordInput control={control} name="password" hint="본인인지 확인하려고 다시 받아요" disabled={busy} testID="input-delete-password" />
        </FormScroll>
        <View style={styles.footer}>
          {why !== null && <SaveFailed message={messageOf(why)} />}
          <Button testID="btn-confirm-delete" label={pending ? '마저 지우기' : '계정 삭제'} size="lg" variant="danger" onPress={remove} loading={busy} disabled={offline || exporting || password === ''} />
          {pending && <Button testID="btn-signout" label="로그아웃하고 나중에 하기" variant="ghost" onPress={signOut} disabled={busy} />}
        </View>
      </AboveKeyboard>
    </SafeArea>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg.base },
  fill:    { flex: 1 },
  body:    { padding: space[5], gap: space[6] },
  texts:   { gap: space[2] },
  heading: { ...typography.title2, color: colors.text.primary },
  lead:    { ...typography.body, color: colors.text.secondary },
  warn:    { ...typography.bodyBold, color: colors.text.primary },
  footer:  { padding: space[5], paddingTop: space[2], gap: space[3] },
});
