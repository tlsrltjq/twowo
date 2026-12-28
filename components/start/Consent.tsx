import { router } from 'expo-router';
import { Check, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';

import { haptic } from '../../design-system/haptics';
import { IconButton } from '../../design-system/IconButton';
import { Row } from '../../design-system/Row';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, size, space, typography } from '../../design-system/tokens';

const DOCUMENTS = [{ slug: 'terms', title: '이용약관' }, { slug: 'privacy', title: '개인정보 처리방침' }] as const;

/** 약관 동의 한 줄. 펼치면 각각을 읽을 수 있다. */
export function Consent({ agreed, onChange, disabled = false }: { agreed: boolean; onChange: (agreed: boolean) => void; disabled?: boolean }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
  return (
    <View>
      <View style={styles.line}>
        <Pressable
          testID="check-agree" disabled={disabled} onPress={() => { haptic.select(); onChange(!agreed); }} style={styles.check}
          accessibilityRole="checkbox" accessibilityState={{ checked: agreed, disabled }} accessibilityLabel="이용약관과 개인정보 처리방침에 모두 동의"
        >
          <View style={[styles.box, agreed && styles.on]}>{agreed && <Check size={size.icon.sm} color={colors.text.inverse} strokeWidth={2.4} />}</View>
          <Text style={styles.label}>모두 동의</Text>
        </Pressable>
        <IconButton icon={open ? ChevronUp : ChevronDown} label={open ? '약관 접기' : '약관 펼치기'} color={colors.text.muted} onPress={() => { Keyboard.dismiss(); setOpen(v => !v); }} testID="btn-agree-open" />
      </View>
      {open && (
        <View style={styles.documents}>
          {DOCUMENTS.map(({ slug, title }, i) => (
            <Row key={slug} testID={`btn-legal-${slug}`} title={title} chevron last={i === DOCUMENTS.length - 1} onPress={() => router.push(`/legal/${slug}`)} />
          ))}
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  line:      { flexDirection: 'row', alignItems: 'center' },
  check:     { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: size.touch },
  box:       { width: size.icon.lg, height: size.icon.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border.strong, alignItems: 'center', justifyContent: 'center' },
  on:        { backgroundColor: colors.text.primary, borderColor: colors.text.primary },
  label:     { ...typography.body, color: colors.text.primary },
  documents: { paddingLeft: size.icon.lg + space[3] },
});
