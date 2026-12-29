import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { clearCoverPhoto, setCoverPhoto } from '../../core/couple/cover';
import { useMembers } from '../../core/members';
import { choosePhoto } from '../../core/photos/pick';
import { useAuthStore } from '../../core/stores/auth.store';
import { Button } from '../../design-system/Button';
import { SaveFailed } from '../../design-system/LoadFailed';
import { Picture } from '../../design-system/Picture';
import { Spinner } from '../../design-system/Spinner';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography } from '../../design-system/tokens';
import { useSubmit } from '../useSubmit';
import { CoverImage } from './CoverImage';

interface CoverFormProps {
  /** false 면 빼는 단추를 두지 않는다 */
  removable?: boolean;
  /** 고르기 시작했다 */
  onPick?: () => void;
  /** 올리는 중인지 */
  onBusy?: (busy: boolean) => void;
  onSaved?: () => void;
}

/** 커버 사진 고르기. 가입 마지막 단계와 설정이 함께 쓴다. */
export function CoverForm({ removable = true, onPick, onBusy, onSaved }: CoverFormProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const uid = useAuthStore(s => s.user?.uid);
  const { couple } = useMembers();
  const cover = couple?.coverPhoto ?? null;
  /** 올리는 동안 먼저 보여 줄 사진 */
  const [uploading, setUploading] = useState<string | null>(null);
  const { busy, failed, submit } = useSubmit('cover');
  useEffect(() => { onBusy?.(busy); }, [busy, onBusy]);

  const change = async () => {
    if (!uid || !couple || busy) return;
    onPick?.();
    const picked = await choosePhoto();
    if (!picked || picked === 'remove') return;
    setUploading(picked.uri);
    await submit(() => setCoverPhoto(couple.id, uid, picked.uri, picked), onSaved);
    setUploading(null);
  };
  const remove = () => { if (couple) void submit(() => clearCoverPhoto(couple.id)); };

  return (
    <View style={styles.body}>
      <View style={styles.frame} testID="cover-preview">
        {uploading !== null ? (
          <>
            <Picture source={{ uri: uploading }} style={styles.image} blurRadius={8} />
            <View style={styles.progress}><Spinner /></View>
          </>
        ) : cover ? <CoverImage cover={cover} style={styles.image} /> : <Text style={styles.empty}>오늘 탭 맨 위에 크게 걸려요</Text>}
      </View>
      {failed && <SaveFailed />}
      <Button testID="btn-cover-pick" label={cover ? '다른 사진 고르기' : '사진 고르기'} size="lg" onPress={() => { void change(); }} disabled={busy} />
      {cover && removable && <Button testID="btn-cover-remove" label="커버 사진 빼기" size="lg" variant="secondary" onPress={remove} loading={busy && uploading === null} disabled={busy} />}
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
