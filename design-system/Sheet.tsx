import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AboveKeyboard } from './AboveKeyboard';
import { FormScroll } from './FormScroll';
import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { radius, space, typography } from './tokens';
import { useBottomInset } from './useBottomInset';
import { useSheetKeyboard } from './useSheetKeyboard';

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
/** 시트가 화면을 채워도 위로 이만큼은 비운다. 맨 위에서 40pt 안쪽을 끌면 iPhone 이 알림 센터를 내려, 손잡이가 듣지 않는다. */
const ABOVE = 44;

/**
 * 아래에서 올라오는 시트. 바깥을 누르거나 손잡이를 끌어내리면 닫힌다.
 * React Native 의 Animated 로 움직이지 않는다. 올라오는 사이에 다시 그리면(자판이 뜨거나 글자를 치면) 시트가 화면 밖에 남는 일이 있었다.
 */
export function Sheet({ visible, onClose, title, locked = false, children, testID }: SheetProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset(space[5]);
  const onFocus = useSheetKeyboard(visible);
  const { height } = useWindowDimensions();
  // 닫은 뒤에도 다 내려갈 때까지는 남겨 둔다.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  // 닫히는 동안에는 마지막에 보여 주던 것을 그대로 둔다. 비워 버리면 내려가면서 시트가 납작해진다.
  const kept = useRef(children);
  if (visible) kept.current = children;
  const shown = useSharedValue(0);
  const drag = useSharedValue(0);

  useEffect(() => {
    if (visible) { drag.value = 0; shown.value = withTiming(1, { duration: OPEN_MS }); return; }
    shown.value = withTiming(0, { duration: CLOSE_MS });
    const gone = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(gone);
  }, [visible, shown, drag]);

  const requestClose = useCallback(() => { if (!locked) onClose(); }, [locked, onClose]);
  const latestClose = useRef(requestClose);
  useEffect(() => { latestClose.current = requestClose; }, [requestClose]);

  const pan = useMemo(() => PanResponder.create({
    // 누르는 순간 나선다. Modal 이 누름을 먼저 차지하므로, 움직인 뒤에 나서면 차례가 오지 않는다.
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_, g) => { drag.value = Math.max(0, g.dy); },
    onPanResponderRelease: (_, g) => {
      const back = withTiming(0, { duration: CLOSE_MS });
      if (g.dy <= DRAG_TO_CLOSE && g.vy <= 1) { drag.value = back; return; }
      latestClose.current();
      // 닫히면 끌어내린 자리에서 이어 내려간다. 저장하는 중이라 닫히지 않으면 잠시 뒤 제자리로 돌아온다.
      drag.value = withDelay(CLOSE_MS, back);
    },
    onPanResponderTerminate: () => { drag.value = withTiming(0, { duration: CLOSE_MS }); },
  }), [drag]);

  const dim = useAnimatedStyle(() => ({ opacity: shown.value }));
  const place = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - shown.value) * height + drag.value }] }));

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={requestClose} statusBarTranslucent>
      <AboveKeyboard style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, dim]}>
          <Pressable style={styles.fill} onPress={requestClose} accessibilityLabel="닫기" testID={testID ? `${testID}-backdrop` : undefined} />
        </Animated.View>
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          onAccessibilityEscape={requestClose}
          style={[styles.panel, { maxHeight: height * 0.9, marginTop: Math.max(insets.top, ABOVE) }, place]}
        >
          <View {...pan.panHandlers} style={styles.grip} testID={testID ? `${testID}-grip` : undefined}>
            <View style={styles.handle} />
            {title !== undefined && <Text style={styles.title} accessibilityRole="header">{title}</Text>}
          </View>
          <FormScroll bounces={false} contentStyle={[styles.content, { paddingBottom: bottom }]} {...(onFocus && { onFocus })}>
            {visible ? children : kept.current}
          </FormScroll>
        </Animated.View>
      </AboveKeyboard>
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
