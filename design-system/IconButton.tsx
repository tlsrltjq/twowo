import { ComponentType } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { useColors } from './ThemeContext';
import { size as sizes } from './tokens';

export type LucideIcon = ComponentType<{ size: number; color: string; strokeWidth: number; fill?: string }>;

interface IconButtonProps {
  icon: LucideIcon;
  /** 화면 낭독기가 읽는 이름. 아이콘만으로는 뜻을 알 수 없어 반드시 적는다. */
  label: string;
  onPress: () => void;
  color?: string;
  size?: keyof typeof sizes.icon;
  /** 켜진 상태(찜한 책갈피)는 속을 채워 그린다 */
  filled?: boolean;
  disabled?: boolean;
  testID?: string;
}

/** 아이콘 하나짜리 버튼. 그림은 작아도 누르는 영역은 44다. */
export function IconButton({ icon: Icon, label, onPress, color, size = 'md', filled = false, disabled = false, testID }: IconButtonProps) {
  const colors = useColors();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.base, (pressed || disabled) && styles.dim]}
    >
      <Icon size={sizes.icon[size]} color={color ?? colors.text.primary} strokeWidth={1.8} {...(filled ? { fill: color ?? colors.text.primary } : {})} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { width: sizes.touch, height: sizes.touch, alignItems: 'center', justifyContent: 'center' },
  dim:  { opacity: 0.4 },
});
