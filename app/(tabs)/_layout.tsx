import { Tabs, usePathname } from 'expo-router';
import { Calendar, Home, MessageCircle, Users } from 'lucide-react-native';
import { ComponentProps, useMemo } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Crashed } from '../../components/Crashed';
import { useAuthStore } from '../../core/stores/auth.store';
import { LucideIcon } from '../../design-system/IconButton';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, typography } from '../../design-system/tokens';
import { useUnreadChat } from '../../features/chat/useUnreadChat';

type TabOptions = NonNullable<ComponentProps<typeof Tabs.Screen>['options']>;

/**
 * Android 에서 글자를 키우면 커진 만큼 탭 막대도 높인다.
 * 아래에 시스템 단추 세 개가 놓인 휴대폰에서는 탭 이름이 그 밑으로 들어가 가려진다.
 */
function useBarHeight(): { height?: number } {
  const { fontScale } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  if (Platform.OS !== 'android') return {};
  return { height: size.tabBar + Math.ceil(typography.tiny.lineHeight * Math.max(fontScale - 1, 0)) + bottom };
}

/**
 * 탭을 길게 눌러서 하는 일은 없다. 그래도 넘겨받은 onLongPress 를 달아 두면 0.5초 넘게 누른 것은 탭을 바꾸지 않고 사라진다.
 * Android 에서는 화면이 잠깐 멈춘 사이의 짧은 누름도 그렇게 사라져서 떼어 낸다.
 */
const pressOnly = (props: object) => (Platform.OS === 'android' ? { ...props, onLongPress: undefined } : props);

export { Crashed as ErrorBoundary };

export default function TabsLayout() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, coupleId } = useAuthStore();
  const pathname = usePathname();
  const barHeight = useBarHeight();
  const unread = useUnreadChat(coupleId, user?.uid ?? null, pathname === '/chat') > 0;

  const tab = (id: string, title: string, Icon: LucideIcon, dot = false): TabOptions => ({
    title,
    tabBarAccessibilityLabel: dot ? `${title}, 새로 온 말이 있어요` : title,
    tabBarButton: props => <Pressable {...pressOnly(props)} testID={`tab-${id}`} />,
    tabBarIcon: ({ color }) => (
      <View>
        <Icon size={size.icon.md} color={color as string} strokeWidth={1.8} />
        {dot && <View style={styles.dot} testID={`tab-${id}-dot`} />}
      </View>
    ),
  });

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text.primary,
        tabBarInactiveTintColor: colors.text.muted,
        tabBarStyle: { backgroundColor: colors.bg.base, borderTopColor: colors.border.subtle, borderTopWidth: hairline, ...barHeight },
        tabBarLabelStyle: typography.tiny,
        sceneStyle: { backgroundColor: colors.bg.base },
      }}
    >
      <Tabs.Screen name="index" options={tab('today', '오늘', Home)} />
      <Tabs.Screen name="chat" options={tab('chat', '채팅', MessageCircle, unread)} />
      <Tabs.Screen name="calendar" options={tab('calendar', '캘린더', Calendar)} />
      <Tabs.Screen name="us" options={tab('us', '우리', Users)} />
    </Tabs>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  dot: { position: 'absolute', top: -space[1] / 2, right: -space[1], width: size.dot, height: size.dot, borderRadius: radius.pill, backgroundColor: colors.accent.primary },
});
