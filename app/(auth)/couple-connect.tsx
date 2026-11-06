import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { doc, DocumentReference } from 'firebase/firestore';
import LottieView from 'lottie-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { signOut } from '../../core/auth';
import { db } from '../../core/config/firebase';
import { cancelPendingInvite, createInvite, joinByCode } from '../../core/couple';
import { Couple, JoinError } from '../../core/couple/types';
import { useFirestoreDoc } from '../../core/firestore-hooks';
import { useAuthStore } from '../../core/stores/auth.store';
import { Button } from '../../design-system/Button';
import { TextField } from '../../design-system/TextField';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { Toast } from '../../design-system/Toast';
import { radius, space, typography } from '../../design-system/tokens';

function formatExpiry(expiresAt: Date): string {
  const hoursLeft = Math.floor((expiresAt.getTime() - Date.now()) / (1000 * 3600));
  if (hoursLeft <= 0) return '곧 만료됩니다';
  return `${hoursLeft}시간 후 만료`;
}

export default function CoupleConnectScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const user = useAuthStore(s => s.user);
  const setCoupleId = useAuthStore(s => s.setCoupleId);

  const [myCode, setMyCode] = useState<string | null>(null);
  const [myCodeExpiry, setMyCodeExpiry] = useState<Date | null>(null);
  const [createdCoupleId, setCreatedCoupleId] = useState<string | null>(null);
  const [inputCode, setInputCode] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [createLoading, setCreateLoading] = useState(false);
  const [joinLoading, setJoinLoading] = useState(false);
  const [accountLoading, setAccountLoading] = useState(false);
  const [canCancelInvite, setCanCancelInvite] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const confettiRef = useRef<LottieView>(null);
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'success'; visible: boolean }>({
    message: '', type: 'error', visible: false,
  });

  const coupleRef = createdCoupleId
    ? (doc(db, 'couples', createdCoupleId) as DocumentReference<Couple>)
    : null;
  const { data: coupleData } = useFirestoreDoc<Couple>(coupleRef);

  const handleSuccess = useCallback((coupleId: string) => {
    setCoupleId(coupleId);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowConfetti(true);
    setTimeout(() => router.replace('/(tabs)'), 2000);
  }, [setCoupleId, router]);

  useEffect(() => {
    if (coupleData?.memberIds?.length === 2) {
      handleSuccess(createdCoupleId!);
    }
  }, [coupleData, createdCoupleId, handleSuccess]);

  if (!user) return null;
  const uid = user.uid;

  const handleCreateCode = async () => {
    setCreateLoading(true);
    try {
      const { code, expiresAt, coupleId } = await createInvite(uid);
      setMyCode(code);
      setMyCodeExpiry(expiresAt);
      setCreatedCoupleId(coupleId);
      setCanCancelInvite(true);
    } catch {
      setToast({ message: '코드 생성에 실패했습니다. 다시 시도해주세요', type: 'error', visible: true });
    } finally {
      setCreateLoading(false);
    }
  };

  const handleShare = async () => {
    if (!myCode) return;
    try {
      await Share.share({ message: `둘다좋아 초대 코드: ${myCode}\n앱에서 코드를 입력하면 바로 연결돼요!` });
    } catch {
      setToast({ message: '공유하지 못했습니다. 코드를 직접 알려주거나 다시 시도해주세요', type: 'error', visible: true });
    }
  };

  const handleCancelInvite = async () => {
    setAccountLoading(true);
    try {
      await cancelPendingInvite(uid);
      setMyCode(null); setMyCodeExpiry(null); setCreatedCoupleId(null);
      setCanCancelInvite(false); setInputError(null);
      setToast({ message: '내 초대를 취소했습니다. 상대방 코드를 입력해주세요', type: 'success', visible: true });
    } catch {
      setToast({ message: '초대를 취소하지 못했습니다. 이미 연결됐는지 확인해주세요', type: 'error', visible: true });
    } finally { setAccountLoading(false); }
  };

  const handleSwitchAccount = async () => {
    setAccountLoading(true);
    try {
      await signOut();
      router.replace('/(auth)/login');
    } catch {
      setToast({ message: '로그아웃하지 못했습니다. 다시 시도해주세요', type: 'error', visible: true });
    } finally { setAccountLoading(false); }
  };

  const handleJoin = async () => {
    const code = inputCode.trim().toUpperCase();
    if (code.length !== 6) {
      setInputError('6자리 코드를 입력해주세요');
      return;
    }
    setInputError(null);
    setJoinLoading(true);
    try {
      const { coupleId } = await joinByCode(uid, code);
      handleSuccess(coupleId);
    } catch (e) {
      if (e instanceof JoinError) {
        const msgs: Record<string, string> = {
          expired:       '코드가 만료되었습니다. 상대방에게 새 코드를 요청해주세요',
          not_found:     '잘못된 코드입니다. 오타가 없는지 확인해주세요',
          self:          '내가 만든 코드는 입력할 수 없습니다',
          already_joined:'내가 만든 초대가 있다면 먼저 취소한 뒤 상대방 코드를 입력해주세요',
          couple_full:   '이미 두 명이 연결된 코드입니다',
        };
        setInputError(msgs[e.reason] ?? '연결에 실패했습니다');
        if (e.reason === 'already_joined') setCanCancelInvite(true);
      } else {
        setToast({ message: '연결에 실패했습니다. 다시 시도해주세요', type: 'error', visible: true });
      }
    } finally {
      setJoinLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>커플 연결</Text>
        <Text style={styles.subtitle}>한 사람이 코드를 만들고, 다른 사람이 입력하면 연결됩니다</Text>
        <Text style={styles.waitingText}>{user.email ?? user.displayName} 계정으로 로그인했어요</Text>

        <View style={styles.section}>
          {myCode ? (
            <View style={styles.codeBox}>
              <Text style={styles.codeLabel}>초대 코드</Text>
              <Text style={styles.codeText}>{myCode}</Text>
              {myCodeExpiry && (
                <Text style={styles.expiry}>{formatExpiry(myCodeExpiry)}</Text>
              )}
              <Text style={styles.waitingText}>상대방이 코드를 입력하면 자동으로 연결됩니다</Text>
              <Button label="코드 공유하기" onPress={handleShare} variant="secondary" />
              <Button label="새 코드 발급" onPress={handleCreateCode} variant="ghost" loading={createLoading} disabled={accountLoading || joinLoading} />
            </View>
          ) : (
            <Button
              label="내 코드 만들기"
              onPress={handleCreateCode}
              loading={createLoading}
              disabled={accountLoading || joinLoading}
              size="lg"
            />
          )}
        </View>

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>또는</Text>
          <View style={styles.dividerLine} />
        </View>

        <View style={styles.section}>
          <TextField
            label="상대방 코드 입력"
            value={inputCode}
            onChangeText={(v) => { setInputCode(v.toUpperCase()); setInputError(null); }}
            placeholder="6자리 코드"
            autoCapitalize="none"
            maxLength={6}
            error={inputError ?? undefined}
          />
          <Button
            label="연결하기"
            onPress={handleJoin}
            loading={joinLoading}
            disabled={inputCode.trim().length === 0 || accountLoading || createLoading}
            size="lg"
          />
        </View>
        {canCancelInvite && <Button label="내 초대 취소" variant="ghost" onPress={handleCancelInvite} loading={accountLoading} disabled={joinLoading || createLoading} />}
        <Button label="연결 도움말" variant="ghost" onPress={() => Alert.alert('연결하는 방법', '두 사람 모두 각자의 계정으로 로그인하세요.\n\n한 사람만 초대 코드를 만들고 상대방이 입력하면 일정·사진·컨디션을 함께 기록할 수 있어요.\n\n둘 다 코드를 만들었다면 한 사람이 내 초대를 취소한 뒤 상대방 코드를 입력하세요. 코드는 연결할 상대방에게만 알려주세요.')} />
        <Button label="다른 계정으로 로그인" variant="secondary" onPress={handleSwitchAccount} loading={accountLoading} disabled={joinLoading || createLoading} />
        <Button label="계정 관리 · 탈퇴" variant="ghost" onPress={() => router.push('/danger-zone')} />
      </ScrollView>

      <Toast
        message={toast.message}
        type={toast.type}
        visible={toast.visible}
        onHide={() => setToast(t => ({ ...t, visible: false }))}
      />
    </KeyboardAvoidingView>

    {showConfetti && (
      <View style={styles.confettiOverlay} pointerEvents="none">
        <Text style={styles.confettiText}>연결됐어요</Text>
        <LottieView
          ref={confettiRef}
          source={require('../../assets/lottie/confetti.json')}
          autoPlay
          loop={false}
          style={styles.confettiAnim}
        />
      </View>
    )}
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  flex:        { flex: 1, backgroundColor: colors.bg.base },
  container:   { flexGrow: 1, padding: space[6], gap: space[6] },
  title:       { ...typography.title1, color: colors.text.primary, textAlign: 'center', marginTop: space[8] },
  subtitle:    { ...typography.body, color: colors.text.secondary, textAlign: 'center' },
  section:     { gap: space[3] },
  codeBox:     {
    backgroundColor: colors.bg.surface,
    borderRadius: radius.lg,
    padding: space[6],
    alignItems: 'center',
    gap: space[3],
  },
  codeLabel:   { ...typography.caption, color: colors.text.secondary },
  codeText:    { ...typography.display, color: colors.accent.ink, letterSpacing: 8 },
  expiry:      { ...typography.tiny, color: colors.text.muted },
  waitingText: { ...typography.caption, color: colors.text.secondary, textAlign: 'center' },
  divider:     { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border.subtle },
  dividerText: { ...typography.caption, color: colors.text.muted },
  confettiOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.overlay,
    zIndex: 100,
  },
  confettiText: {
    ...typography.title1,
    color: colors.text.inverse,
    zIndex: 101,
  },
  confettiAnim: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
});
