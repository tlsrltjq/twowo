import { useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { clearCoverPhoto, setCoverPhoto } from '../../core/couple/cover';
import { useMembers } from '../../core/members';
import { choosePhoto } from '../../core/photos/pick';
import { useAuthStore } from '../../core/stores/auth.store';
import { Button } from '../../design-system/Button';
import { haptic } from '../../design-system/haptics';
import { SaveFailed } from '../../design-system/LoadFailed';
import { Spinner } from '../../design-system/Spinner';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography } from '../../design-system/tokens';
import { CoverImage } from './CoverImage';

/** 커버 사진 고르기. 가입 마지막 단계와 설정이 함께 쓴다. */
export function CoverForm({ onSaved }: { onSaved?: () => void }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const uid = useAuthStore(s => s.user?.uid);
  const { couple } = useMembers();
  const cover = couple?.coverPhoto ?? null;
  /** 올리는 동안 먼저 보여 줄 사진 */
  const [uploading, setUploading] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = uploading !== null || removing;

  const run = async (work: () => Promise<void>) => {
    setFailed(false);
    try { await work(); haptic.success(); return true; }
    catch (error) {
      console.error('[cover] 저장하지 못했어요', error);
      haptic.warning(); setFailed(true); return false;
    }
  };

  const change = async () => {
    if (!uid || !couple || busy) return;
    const picked = await choosePhoto();
    if (!picked || picked === 'remove') return;
    setUploading(picked.uri);
    const saved = await run(() => setCoverPhoto(couple.id, uid, picked.uri, picked));
    setUploading(null);
    if (saved) onSaved?.();
  };

  const remove = async () => {
    if (!couple || busy) return;
    setRemoving(true);
    await run(() => clearCoverPhoto(couple.id));
    setRemoving(false);
  };

  return (
    <View style={styles.body}>
      <View style={styles.frame} testID="cover-preview">
        {uploading !== null ? (
          <>
            <Image source={{ uri: uploading }} style={styles.image} blurRadius={8} />
            <View style={styles.progress}><Spinner /></View>
          </>
        ) : cover ? <CoverImage cover={cover} style={styles.image} /> : <Text style={styles.empty}>오늘 탭 맨 위에 크게 걸려요</Text>}
      </View>
      {failed && <SaveFailed />}
      <Button testID="btn-cover-pick" label={cover ? '다른 사진 고르기' : '사진 고르기'} onPress={() => { void change(); }} disabled={busy} />
      {cover && <Button testID="btn-cover-remove" label="커버 사진 빼기" variant="secondary" onPress={remove} loading={removing} disabled={busy} />}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  body:     { gap: space[3] },
  frame:    { height: size.cover, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.bg.subtle, borderWidth: hairline, borderColor: colors.border.subtle, alignItems: 'center', justifyContent: 'center' },
  image:    { ...StyleSheet.absoluteFill },
  progress: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  empty:    { ...typography.caption, color: colors.text.muted },
});
