import { Href, Redirect, router, Tabs, usePathname } from 'expo-router';
import {
  Calendar,
  FlaskConical,
  Gift,
  HandHeart,
  Heart,
  Home,
  MessageCircle,
  Moon,
  Music2,
  Settings,
  Sparkles,
  Target,
  ThumbsUp,
  Users,
  Utensils,
  X,
} from 'lucide-react-native';
import { ComponentType, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFeatureSettings } from '../../core/features';
import { SidebarContext } from '../../core/sidebar.context';
import { useAuthStore } from '../../core/stores/auth.store';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, shadow, space, typography } from '../../design-system/tokens';
import { subscribeUnreadCount } from '../../features/chat';

const SIDEBAR_WIDTH = 280;

type LucideIcon = ComponentType<{ size: number; color: string; strokeWidth: number }>;

interface SidebarItem {
  label: string;
  Icon: LucideIcon;
  route: string;
  comingSoon?: boolean;
}

const ALL_SIDEBAR_ITEMS: (SidebarItem & { featureId: string })[] = [
  { label: '데이트 빙고',       Icon: Target,    route: '/(features)/bingo',          featureId: 'couple-bingo' },
  { label: '둘다좋아',          Icon: Users,     route: '/(features)/vote',            featureId: 'date-decision' },
  { label: '자기 전 한 마디',   Icon: Moon,      route: '/(features)/night-message',   featureId: 'night-message' },
  { label: '칭찬 저금통',       Icon: ThumbsUp,  route: '/(features)/compliment-jar',  featureId: 'compliment-jar' },
  { label: '오늘의 밥',         Icon: Utensils,  route: '/(features)/daily-food',      featureId: 'daily-food' },
  { label: '처음 한 것들',      Icon: Sparkles,  route: '/(features)/first-moments',   featureId: 'first-moments' },
  { label: '선물 위시리스트',   Icon: Gift,      route: '/(features)/gift-wishlist',   featureId: 'gift-wishlist' },
  { label: '오늘의 고마움',     Icon: HandHeart, route: '/(features)/daily-gratitude', featureId: 'daily-gratitude' },
  { label: '우리의 플레이리스트', Icon: Music2,  route: '/(features)/our-playlist',    featureId: 'our-playlist' },
];

export default function TabsLayout() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, coupleId, accountDeletionPending } = useAuthStore();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  const chatSeenAt = useRef(new Date());
  const [unreadChat, setUnreadChat]             = useState(0);
  const featureSettings = useFeatureSettings(coupleId);

  useEffect(() => {
    if (!coupleId || !user) return;
    return subscribeUnreadCount(coupleId, user.uid, chatSeenAt.current, setUnreadChat);
  }, [coupleId, user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (pathname === '/chat') {
      chatSeenAt.current = new Date();
      setUnreadChat(0);
    }
  }, [pathname]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const slideAnim = useRef(new Animated.Value(SIDEBAR_WIDTH)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  if (!user) return <Redirect href="/(auth)/login" />;
  if (accountDeletionPending) return <Redirect href="/danger-zone" />;
  if (!coupleId) return <Redirect href="/(auth)/couple-connect" />;

  const openSidebar = () => {
    setSidebarOpen(true);
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: 0, duration: 240, useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 1, duration: 240, useNativeDriver: true }),
    ]).start();
  };

  const closeSidebar = () => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: SIDEBAR_WIDTH, duration: 200, useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => setSidebarOpen(false));
  };

  const enabledSidebarItems = ALL_SIDEBAR_ITEMS.filter(
    item => featureSettings[item.featureId] === true,
  );

  const handleSidebarItem = (item: SidebarItem) => {
    if (item.comingSoon) return;
    closeSidebar();
    router.push(item.route as Href);
  };

  return (
    <SidebarContext.Provider value={{ isOpen: sidebarOpen, open: openSidebar, close: closeSidebar }}>
      <View style={styles.root}>
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: colors.accent.primary,
            tabBarInactiveTintColor: colors.text.muted,
            tabBarStyle: {
              backgroundColor: colors.bg.base,
              borderTopColor: colors.border.strong,
              borderTopWidth: hairline,
            },
            tabBarLabelStyle: { ...typography.tiny },
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: '홈',
              tabBarButton: (props) => <Pressable {...(props as object)} testID="tab-home" />,
              tabBarIcon: ({ color, size }) => <Home size={size} color={color as string} strokeWidth={1.6} />,
            }}
          />
          <Tabs.Screen
            name="chat"
            options={{
              title: '채팅',
              tabBarButton: (props) => <Pressable {...(props as object)} testID="tab-chat" />,
              tabBarIcon: ({ color, size }) => <MessageCircle size={size} color={color as string} strokeWidth={1.6} />,
              ...(unreadChat > 0 ? { tabBarBadge: Math.min(unreadChat, 9) } : {}),
            }}
          />
          <Tabs.Screen
            name="calendar"
            options={{
              title: '캘린더',
              tabBarButton: (props) => <Pressable {...(props as object)} testID="tab-calendar" />,
              tabBarIcon: ({ color, size }) => <Calendar size={size} color={color as string} strokeWidth={1.6} />,
            }}
          />
          <Tabs.Screen
            name="mood"
            options={{
              title: '컨디션',
              tabBarButton: (props) => <Pressable {...(props as object)} testID="tab-mood" />,
              tabBarIcon: ({ color, size }) => <Heart size={size} color={color as string} strokeWidth={1.6} />,
            }}
          />
          <Tabs.Screen
            name="lab"
            options={{
              title: '실험실',
              tabBarButton: (props) => <Pressable {...(props as object)} testID="tab-lab" />,
              tabBarIcon: ({ color, size }) => <FlaskConical size={size} color={color as string} strokeWidth={1.6} />,
            }}
          />
          <Tabs.Screen
            name="settings"
            options={{
              title: '설정',
              tabBarButton: (props) => <Pressable {...(props as object)} testID="tab-settings" />,
              tabBarIcon: ({ color, size }) => <Settings size={size} color={color as string} strokeWidth={1.6} />,
            }}
          />
        </Tabs>

        {sidebarOpen && (
          <>
            <Animated.View
              style={[styles.backdrop, { opacity: backdropOpacity }]}
              pointerEvents="auto"
            >
              <Pressable style={StyleSheet.absoluteFill} onPress={closeSidebar} />
            </Animated.View>

            <Animated.View
              style={[
                styles.sidebar,
                { paddingTop: insets.top + space[3] },
                { transform: [{ translateX: slideAnim }] },
              ]}
            >
              <View style={styles.sidebarHeader}>
                <Text style={styles.sidebarTitle}>더 많은 기능</Text>
                <TouchableOpacity testID="btn-sidebar-close" onPress={closeSidebar} style={styles.closeBtn}>
                  <X size={20} color={colors.text.muted} strokeWidth={1.8} />
                </TouchableOpacity>
              </View>

              {enabledSidebarItems.length === 0 ? (
                <View style={styles.sidebarEmpty}>
                  <Text style={styles.sidebarEmptyText}>
                    실험실에서 켠 기능이 여기에 모여요
                  </Text>
                </View>
              ) : (
                enabledSidebarItems.map(item => (
                  <TouchableOpacity
                    key={item.route}
                    testID={`sidebar-item-${item.featureId}`}
                    style={styles.sidebarItem}
                    onPress={() => handleSidebarItem(item)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.sidebarIconWrap}>
                      <item.Icon size={18} color={colors.text.secondary} strokeWidth={1.6} />
                    </View>
                    <Text style={styles.sidebarItemLabel}>{item.label}</Text>
                  </TouchableOpacity>
                ))
              )}
            </Animated.View>
          </>
        )}
      </View>
    </SidebarContext.Provider>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  root:                  { flex: 1 },

  backdrop:              {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
    zIndex: 10,
  },

  sidebar:               {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: SIDEBAR_WIDTH,
    backgroundColor: colors.bg.surface,
    zIndex: 11,
    paddingHorizontal: space[5],
    paddingBottom: space[8],
    ...shadow.lg,
  },

  sidebarHeader:         {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: space[3],
    borderBottomWidth: hairline,
    borderBottomColor: colors.border.strong,
  },
  sidebarTitle:          { ...typography.label, color: colors.text.secondary },
  closeBtn:              { padding: space[2] },

  sidebarItem:           {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[4],
    borderBottomWidth: hairline,
    borderBottomColor: colors.border.subtle,
  },
  sidebarItemDisabled:   { opacity: 0.5 },
  sidebarIconWrap:       { width: space[6], alignItems: 'flex-start', justifyContent: 'center' },
  sidebarItemLabel:      { ...typography.body, color: colors.text.primary, flex: 1 },
  sidebarEmpty:          { paddingVertical: space[6] },
  sidebarEmptyText:      { ...typography.caption, color: colors.text.muted },
});
