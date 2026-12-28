import { Camera } from 'lucide-react-native';
import { useMemo } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

import type { PhotoEdit } from '../../core/photos/attached';
import { choosePhoto } from '../../core/photos/pick';
import { haptic } from '../../design-system/haptics';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, scrim, size, space, typography, white } from '../../design-system/tokens';
import { LargePhoto } from '../LargePhoto';
import { Line } from './Line';

export interface PhotoDraft {
  /** 지금 보여 줄 사진. 없으면 null */
  source: string | null;
  thumb?: string | null;
  /** 저장할 때 할 일 */
  edit: PhotoEdit;
}

/** 저장된 사진을 그대로 두는 것에서 시작한다. */
export const keepPhoto = (record?: { photoUrl: string | null; thumb: string | null }): PhotoDraft => ({ source: record?.photoUrl ?? null, thumb: record?.thumb ?? null, edit: 'keep' });

/** 폼의 사진 한 장. 비었으면 한 줄, 있으면 그 사진을 보여 주고 누르면 바꾸거나 뺀다. */
export function PhotoSlot({ value, onChange, disabled = false }: { value: PhotoDraft; onChange: (draft: PhotoDraft) => void; disabled?: boolean }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const choose = async () => {
    Keyboard.dismiss(); // 그대로 두면 사진을 고르고 돌아올 때 자판이 다시 올라온다.
    const picked = await choosePhoto({ removable: value.source !== null });
    if (picked === null) return;
    haptic.select();
    onChange(picked === 'remove' ? { source: null, edit: null } : { source: picked.uri, edit: picked });
  };
  const press = { onPress: () => { void choose(); }, disabled, accessibilityRole: 'button' as const };

  if (value.source === null) {
    return (
      <Line icon={Camera}>
        <Pressable {...press} testID="photo-slot" style={styles.empty}><Text style={styles.text}>사진 넣기</Text></Pressable>
      </Line>
    );
  }
  return (
    <Pressable {...press} testID="photo-slot" accessibilityLabel="사진 바꾸기" style={styles.filled}>
      <LargePhoto source={value.source} thumb={value.thumb ?? null} style={styles.photo} />
      <View style={styles.badge}><Text style={styles.badgeText}>바꾸기</Text></View>
    </Pressable>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  empty:     { flex: 1, minHeight: size.row, justifyContent: 'center' },
  text:      { ...typography.body, color: colors.text.muted },
  filled:    { paddingVertical: space[4] },
  photo:     { width: '100%', height: size.cover, borderRadius: radius.lg },
  badge:     { position: 'absolute', right: space[3], bottom: space[4] + space[3], borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: space[1], backgroundColor: scrim.strong },
  badgeText: { ...typography.tiny, color: white },
});
