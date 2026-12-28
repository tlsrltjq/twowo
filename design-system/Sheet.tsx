import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormScroll } from './FormScroll';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { radius, space, typography } from './tokens';
import { useBottomInset } from './useBottomInset';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** 저장하는 동안에는 바깥을 눌러도 닫히지 않는다 */
  locked?: boolean;
  children: ReactNode;
  testID?: string;
}

const OPEN_MS = 220;
const CLOSE_MS = 160;
/** 이만큼 끌어내리면 닫는다 */
const DRAG_TO_CLOSE = 90;

/** 아래에서 올라오는 시트. 바깥을 누르거나 손잡이를 끌어내리면 닫힌다. */
export function Sheet({ visible, onClose, title, locked = false, children, testID }: SheetProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset(space[5]);
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  // 닫히는 동안에는 마지막에 보여 주던 것을 그대로 둔다. 비워 버리면 내려가면서 시트가 납작해진다.
  const kept = useRef(children);
  if (visible) kept.current = children;
  const shown = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) { setMounted(true); drag.setValue(0); }
    const animation = Animated.timing(shown, { toValue: visible ? 1 : 0, duration: visible ? OPEN_MS : CLOSE_MS, useNativeDriver: true });
    animation.start(({ finished }) => { if (finished && !visible) setMounted(false); });
    return () => animation.stop();
  }, [visible, shown, drag]);

  const requestClose = useCallback(() => { if (!locked) onClose(); }, [locked, onClose]);
  const latestClose = useRef(requestClose);
  useEffect(() => { latestClose.current = requestClose; }, [requestClose]);

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > DRAG_TO_CLOSE || g.vy > 1) latestClose.current();
      Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    },
  }), [drag]);

  if (!mounted) return null;

  const translateY = Animated.add(shown.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag);

  return (
    <Modal visible transparent animationType="none" onRequestClose={requestClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: shown }]}>
          <Pressable style={styles.fill} onPress={requestClose} accessibilityLabel="닫기" testID={testID ? `${testID}-backdrop` : undefined} />
        </Animated.View>
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          style={[styles.panel, { maxHeight: height * 0.9, marginTop: insets.top, paddingBottom: bottom, transform: [{ translateY }] }]}
        >
          <View {...pan.panHandlers} style={styles.grip}>
            <View style={styles.handle} />
            {title !== undefined && <Text style={styles.title} accessibilityRole="header">{title}</Text>}
          </View>
          <FormScroll bounces={false} contentStyle={styles.content}>
            {visible ? children : kept.current}
          </FormScroll>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  fill:     { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: colors.overlay },
  // 자판이 올라오면 남은 높이에 맞춰 줄어든다. 줄지 않으면 윗부분이 화면 밖으로 밀려난다.
  panel:    { flexShrink: 1, backgroundColor: colors.bg.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  grip:     { alignItems: 'center', paddingTop: space[2], paddingBottom: space[3], gap: space[3] },
  handle:   { width: space[8], height: space[1], borderRadius: radius.pill, backgroundColor: colors.border.strong },
  title:    { ...typography.title3, color: colors.text.primary, alignSelf: 'stretch', paddingHorizontal: space[5] },
  content:  { paddingHorizontal: space[5], gap: space[4] },
});
