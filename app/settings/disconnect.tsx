import { router } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Facts } from '../../components/settings/Facts';
import { LinkText } from '../../components/settings/LinkText';
import { useExportRecords } from '../../components/useExportRecords';
import { useSubmit } from '../../components/useSubmit';
import { leaveCouple } from '../../core/auth/session';
import { useMembers } from '../../core/members';
import { useOffline } from '../../core/utils/useOffline';
import { Button } from '../../design-system/Button';
import { FormScroll } from '../../design-system/FormScroll';
import { haptic } from '../../design-system/haptics';
import { SaveFailed } from '../../design-system/LoadFailed';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { size, space, textScale, typography } from '../../design-system/tokens';

/** 자판마다 한글을 다르게 이어 붙일 수 있어 같은 꼴로 맞춘 뒤 견준다. */
const same = (a: string, b: string) => a.trim().normalize('NFC') === b.trim().normalize('NFC');

/** 연결 끊기. 상대 이름을 다 적어야 끊을 수 있다. 끝나면 끊긴 화면이 저절로 열린다. */
export default function DisconnectScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { partner } = useMembers();
  const offline = useOffline();
  const { exporting, exportRecords } = useExportRecords();
  const { submit, busy, failed } = useSubmit('disconnect', { quiet: true });
  const [typed, setTyped] = useState('');
  usePreventRemove(busy, () => {});

  const leave = () => { haptic.warning(); void submit(leaveCouple); };

  return (
    <SafeAreaView style={styles.screen} testID="screen-disconnect">
      <ScreenHeader title="연결 끊기" onBack={busy ? undefined : () => router.back()} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FormScroll style={styles.fill} contentStyle={styles.body}>
          <Facts items={[
            `${partner.name}의 앱에서도 바로 끊겨요`,
            '둘이 남긴 기록과 사진은 두 사람 모두 볼 수 없게 돼요. 지워지지는 않아요',
            '새로 연결해도 지금까지의 기록은 옮겨지지 않아요',
            '둘 다 새 연결을 시작하기 전까지는 내가 되돌릴 수 있어요',
          ]} />
          <LinkText testID="btn-export-records" label={exporting ? '기록을 모으고 있어요' : '끊기 전에 기록을 파일로 저장하기'} onPress={() => { void exportRecords(); }} disabled={offline || exporting || busy} />
          <View style={styles.field}>
            <Text style={styles.ask}>끊으려면 {partner.name}의 이름을 적어 주세요</Text>
            <TextInput
              maxFontSizeMultiplier={textScale.body} testID="input-partner-name" value={typed} onChangeText={setTyped} editable={!busy} placeholder={partner.name} placeholderTextColor={colors.text.muted}
              accessibilityLabel="상대 이름" autoCapitalize="none" autoCorrect={false} autoComplete="off" style={styles.input}
            />
          </View>
        </FormScroll>
        <View style={styles.footer}>
          {failed && <SaveFailed message="끊지 못했어요. 다시 눌러 주세요" />}
          <Button testID="btn-confirm-disconnect" label="연결 끊기" size="lg" variant="danger" onPress={leave} loading={busy} disabled={offline || !same(typed, partner.name)} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.base },
  fill:   { flex: 1 },
  body:   { padding: space[5], gap: space[5] },
  field:  { gap: space[1] },
  ask:    { ...typography.body, color: colors.text.primary },
  input:  { ...typography.title3, lineHeight: undefined, color: colors.text.primary, minHeight: size.row, borderBottomWidth: 1, borderBottomColor: colors.border.strong },
  footer: { padding: space[5], paddingTop: space[2], gap: space[3] },
});
