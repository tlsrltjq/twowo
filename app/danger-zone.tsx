import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountDeletionPendingError, deleteAccount, signOut } from '../core/auth';
import { disconnectCouple } from '../core/couple';
import { cancelMoodReminder } from '../core/notifications';
import { useAuthStore } from '../core/stores/auth.store';
import { useColors } from '../design-system/ThemeContext';
import { Colors } from '../design-system/themes';
import { radius, space, typography } from '../design-system/tokens';

export default function DangerZonePage() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, coupleId, accountDeletionPending, setDeletingAccount, setAccountDeletionPending } = useAuthStore();

  const [deleteStep, setDeleteStep]         = useState<'idle' | 'confirm'>('idle');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting]             = useState(false);

  const handleDisconnect = () => {
    Alert.alert('커플 연결 해제', '연결을 해제하면 상대방 앱에서도 즉시 연결이 끊깁니다.\n정말 해제하시겠어요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '해제하기', style: 'destructive',
        onPress: () => Alert.alert('마지막 확인', '정말요?', [
          { text: '취소', style: 'cancel' },
          {
            text: '네, 해제합니다', style: 'destructive',
            onPress: async () => {
              if (!user || !coupleId) return;
              try {
                await disconnectCouple(user.uid, coupleId);
                router.replace('/(auth)/couple-connect');
              }
              catch { Alert.alert('오류', '해제 중 문제가 발생했습니다.'); }
            },
          },
        ]),
      },
    ]);
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    setDeleting(true);
    setDeletingAccount(true);
    try {
      await deleteAccount(deletePassword);
      await cancelMoodReminder().catch(() => {});
      setAccountDeletionPending(false);
      router.replace('/(auth)/login');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      if (e instanceof AccountDeletionPendingError) {
        setAccountDeletionPending(true);
        await cancelMoodReminder().catch(() => {});
        Alert.alert('계정 삭제를 마무리해주세요', e.message);
      } else if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        Alert.alert('오류', '비밀번호가 올바르지 않아요');
      } else {
        Alert.alert('오류', '탈퇴 중 문제가 발생했어요. 다시 시도해주세요');
      }
    } finally {
      setDeleting(false);
      setDeletingAccount(false);
      setDeleteStep('idle');
      setDeletePassword('');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>

        {/* 헤더 */}
        <View style={styles.header}>
          {!accountDeletionPending ? (
            <TouchableOpacity testID="btn-back" disabled={deleting} onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="뒤로가기">
              <Text style={styles.backText}>‹</Text>
            </TouchableOpacity>
          ) : <View style={styles.backBtn} />}
          <Text style={styles.title}>{accountDeletionPending ? '계정 삭제 마무리' : '연결 해제 · 탈퇴'}</Text>
          <View style={styles.backBtn} />
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">

          {/* 커플 연결 해제 */}
          {!accountDeletionPending && coupleId && <View style={styles.section}>
            <Text style={styles.sectionTitle}>커플 연결 해제</Text>
            <View style={styles.card}>
              <Text style={styles.desc}>
                연결을 해제하면 상대방 앱에서도 즉시 연결이 끊깁니다.{'\n'}
                기존 데이터는 보관되며 새 연결로 이전되지 않습니다. 필요한 기록은 해제 전에 설정에서 파일로 내보내세요.
              </Text>
              <TouchableOpacity disabled={deleting} onPress={handleDisconnect} style={styles.dangerBtn}>
                <Text style={styles.dangerBtnText}>커플 연결 해제</Text>
              </TouchableOpacity>
            </View>
          </View>}

          {/* 회원 탈퇴 */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>회원 탈퇴</Text>
            <View style={styles.card}>
              <Text style={styles.desc}>
                {accountDeletionPending
                  ? '연결 해제와 프로필 정리는 완료됐습니다. 비밀번호를 입력해 로그인 계정 삭제를 마무리해주세요.'
                  : '탈퇴하면 로그인 계정·프로필·알림 정보가 삭제되고 커플 연결이 해제됩니다.'}{'\n\n'}
                두 사람이 공유한 사진·대화·일정은 보관되며, 해제 후에는 양쪽 모두 앱에서 볼 수 없습니다. 새 계정이나 새 연결로 이전되지 않습니다.{'\n\n'}
                이전 로그인으로 다시 접근하지 못하도록 계정 식별자와 탈퇴 요청 시각만 남깁니다.
                {!accountDeletionPending && coupleId ? '\n\n필요한 기록은 탈퇴 전에 설정에서 파일로 내보내세요.' : ''}
              </Text>

              {deleteStep === 'idle' && (
                <TouchableOpacity
                  testID="btn-delete-account"
                  onPress={() => setDeleteStep('confirm')}
                  style={[styles.dangerBtn, styles.dangerBtnOutline]}
                >
                  <Text style={[styles.dangerBtnText, { color: colors.status.danger }]}>{accountDeletionPending ? '계정 삭제 마무리' : '회원 탈퇴'}</Text>
                </TouchableOpacity>
              )}

              {deleteStep === 'confirm' && (
                <View style={styles.reauthBox}>
                  <Text style={styles.reauthLabel}>비밀번호를 입력해 탈퇴를 확인하세요</Text>
                  <TextInput
                    testID="input-delete-password"
                    style={styles.reauthInput}
                    value={deletePassword}
                    onChangeText={setDeletePassword}
                    placeholder="현재 비밀번호"
                    placeholderTextColor={colors.text.muted}
                    secureTextEntry
                    autoFocus
                  />
                  <View style={styles.btnRow}>
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      disabled={deleting}
                      onPress={() => { setDeleteStep('idle'); setDeletePassword(''); }}
                    >
                      <Text style={styles.cancelBtnText}>취소</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      testID="btn-confirm-delete"
                      style={[styles.dangerBtn, { flex: 1, marginTop: 0 }]}
                      onPress={handleDeleteAccount}
                      disabled={deleting || !deletePassword.trim()}
                    >
                      <Text style={styles.dangerBtnText}>{deleting ? '처리 중...' : '탈퇴 확인'}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          </View>

          {accountDeletionPending && (
            <TouchableOpacity disabled={deleting} onPress={async () => {
              try {
                await signOut();
                router.replace('/(auth)/login');
              } catch {
                Alert.alert('오류', '로그아웃하지 못했습니다. 다시 시도해주세요');
              }
            }} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>로그아웃하고 나중에 마무리</Text>
            </TouchableOpacity>
          )}

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  safeArea:         { flex: 1, backgroundColor: colors.bg.base },
  flex:             { flex: 1 },
  header:           { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[4], paddingVertical: space[3] },
  backBtn:          { width: 40 },
  backText:         { fontSize: 28, color: colors.accent.ink, lineHeight: 32 },
  title:            { ...typography.bodyBold, color: colors.text.primary },
  body:             { padding: space[4], gap: space[5], paddingBottom: 48 },

  section:          { gap: space[2] },
  sectionTitle:     { ...typography.caption, color: colors.text.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  card:             { backgroundColor: colors.bg.surface, borderRadius: radius.lg, padding: space[5], gap: space[3] },

  desc:             { ...typography.caption, color: colors.text.secondary, lineHeight: 20 },
  dangerBtn:        { marginTop: space[1], padding: space[4], backgroundColor: colors.status.danger, borderRadius: radius.md, alignItems: 'center' },
  dangerBtnOutline: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.status.danger },
  dangerBtnText:    { ...typography.body, color: colors.text.inverse, fontFamily: 'Pretendard-SemiBold' },

  reauthBox:        { gap: space[3] },
  reauthLabel:      { ...typography.caption, color: colors.text.secondary },
  reauthInput:      { ...typography.body, color: colors.text.primary, backgroundColor: colors.bg.subtle, borderRadius: radius.md, padding: space[3] },
  btnRow:           { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  cancelBtn:        { paddingHorizontal: space[2], paddingVertical: space[1] },
  cancelBtnText:    { ...typography.caption, color: colors.text.muted },
});
