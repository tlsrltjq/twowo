import { StatusBar } from 'expo-status-bar';
import { Download, Star, Trash2, X } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useMembers } from '../core/members';
import { readyPhotoUri, resolvePhotoUri } from '../core/photos';
import { usePhoto } from '../core/photos/PhotoImage';
import { askToOpenSettings } from '../core/photos/pick';
import { saveToDevice } from '../core/photos/save';
import { showAlert } from '../core/utils/alert';
import { formatClock, toKSTTime, toKSTYMD } from '../core/utils/date';
import { haptic } from '../design-system/haptics';
import { IconButton, LucideIcon } from '../design-system/IconButton';
import { Picture } from '../design-system/Picture';
import { Text } from '../design-system/Text';
import { black, radius, scrim, size, space, typography, white } from '../design-system/tokens';
import { useAttempt } from './useAttempt';
import { useNote } from './useNote';
import { useStayOnPage } from './useStayOnPage';

export interface ViewerPhoto {
  id: string;
  /** 큰 사진: fsphoto 참조·data URL·http 주소 */
  source: string;
  /** 큰 사진이 오기 전에 흐리게 보여 줄 작은 사진 */
  thumb?: string | null;
  /** 올린 사람. 기록이 없는 옛 사진은 null */
  by?: string | null;
  at?: Date | null;
}

export interface ViewerAction { key: string; icon: LucideIcon; label: string; on?: boolean; onPress: () => void }

interface PhotoViewerProps {
  photos: ViewerPhoto[];
  /** 처음 보여 줄 사진. null 이면 닫혀 있다. */
  startId: string | null;
  onClose: () => void;
  /** 내가 올린 사진과 올린 사람을 모르는 사진에만 지우기가 나온다. */
  onDelete?: (photo: ViewerPhoto) => Promise<void>;
  /** 일정 사진에서만: 지금 대표 사진과 바꾸는 동작 */
  coverId?: string | null;
  onMakeCover?: (photo: ViewerPhoto) => Promise<void>;
  /** 화면마다 더하는 동작(다시 찍기, 하트) */
  actions?: (photo: ViewerPhoto) => ViewerAction[];
  /** 나눠 읽는 목록: 전체 장수와, 읽어 둔 끝에 가까워졌을 때 더 읽기. 전체를 알 수 없으면 null 이고 순서를 숨긴다. */
  total?: number | null;
  onNearEnd?: () => void;
}

const CLOSE_AT = 120;
const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;

/** 일정·채팅·오늘의 밥·쌓는 기록·우리 탭이 함께 쓰는 전체 화면 사진 보기 */
export function PhotoViewer(props: PhotoViewerProps) {
  return (
    <Modal visible={props.startId !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={props.onClose}>
      {props.startId !== null && (
        <GestureHandlerRootView style={styles.fill}><StatusBar style="light" /><Pages {...props} startId={props.startId} /></GestureHandlerRootView>
      )}
    </Modal>
  );
}

/** 열었을 때의 순서를 지킨다. 대표 사진을 바꿔 목록의 순서가 달라져도 보던 사진이 옆으로 밀리지 않는다. */
function useSteadyOrder(photos: ViewerPhoto[]): ViewerPhoto[] {
  const [places] = useState(() => new Map(photos.map((p, i) => [p.id, i])));
  return useMemo(() => {
    const place = (p: ViewerPhoto) => places.get(p.id) ?? places.size;
    return [...photos].sort((a, b) => place(a) - place(b));
  }, [photos, places]);
}

function Pages({ photos: given, startId, onClose, onDelete, coverId, onMakeCover, actions, total = 0, onNearEnd }: PhotoViewerProps & { startId: string }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { me, partner } = useMembers();
  const photos = useSteadyOrder(given);
  const start = useMemo(() => Math.max(0, photos.findIndex(p => p.id === startId)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [index, setIndex] = useState(start);
  const [chrome, setChrome] = useState(true);
  /** 확대해 둔 사진. 그 사진을 보는 동안에는 옆으로 넘기지 않는다. */
  const [zoomed, setZoomed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useNote();
  const attempt = useAttempt();
  const drag = useSharedValue(0);
  const at = Math.min(index, photos.length - 1);
  const photo = photos[at];
  const list = useRef<FlatList<ViewerPhoto>>(null);
  useStayOnPage(list, index, photos.length, width);

  // 마지막 한 장을 지웠거나 상대가 지워 볼 사진이 없으면 닫는다.
  useEffect(() => { if (photos.length === 0) onClose(); }, [photos.length, onClose]);

  const run = async (key: string, work: () => Promise<string | null>, failedText: string, done: () => void = haptic.success) => {
    if (busy) return;
    setBusy(key);
    try { setNote(await work()); done(); }
    catch (error) { console.error(`[viewer] ${key}`, error); haptic.warning(); setNote(failedText); }
    finally { setBusy(null); }
  };

  // 이미 읽은 사진은 인터넷 없이도 저장한다. 아직이면 읽은 뒤에 저장한다.
  const save = ({ source }: ViewerPhoto) => run('save', async () => {
    const uri = readyPhotoUri(source) ?? await attempt(() => resolvePhotoUri(source));
    if (!uri) throw new Error('큰 사진을 읽지 못함');
    if (await saveToDevice(uri) === 'denied') { askToOpenSettings('사진'); return null; }
    return '사진 보관함에 저장했어요';
  }, '저장하지 못했어요');

  const confirmDelete = (target: ViewerPhoto) => showAlert('이 사진을 지울까요?', '두 사람 모두에게서 지워져요', [
    { text: '그만두기', style: 'cancel' },
    { text: '지우기', style: 'destructive', onPress: () => { haptic.warning(); void run('delete', async () => { await attempt(() => onDelete!(target)); return null; }, '지우지 못했어요', () => {}); } },
  ]);

  const toggleChrome = useCallback(() => setChrome(on => !on), []);
  const backdrop = useAnimatedStyle(() => ({ opacity: 1 - Math.min(Math.abs(drag.value) / 400, 0.6) }));

  if (!photo) return null;
  const owner = photo.by === me.uid ? me.name : photo.by === partner.uid ? partner.name : null;
  const when = photo.at ? `${dayText(photo.at)} ${formatClock(toKSTTime(photo.at))}` : null;
  const canDelete = onDelete !== undefined && (photo.by == null || photo.by === me.uid);
  const isCover = coverId === photo.id;

  return (
    <View style={styles.fill} testID="photo-viewer" accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdrop]} />
      <FlatList
        ref={list}
        testID="viewer-pages"
        data={photos}
        keyExtractor={p => p.id}
        horizontal
        pagingEnabled
        scrollEnabled={zoomed !== photo.id}
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={start}
        initialNumToRender={1}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onScroll={e => setIndex(Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)))}
        scrollEventThrottle={32}
        windowSize={3}
        onEndReached={onNearEnd}
        onEndReachedThreshold={2}
        renderItem={({ item }) => (
          <Page photo={item} width={width} height={height} drag={drag} onTap={toggleChrome} onZoom={setZoomed} onClose={onClose} />
        )}
      />
      {chrome && (
        <>
          <View style={[styles.top, { paddingTop: insets.top }]} pointerEvents="box-none">
            <IconButton icon={X} label="닫기" onPress={onClose} color={white} size="lg" testID="btn-viewer-close" />
            {photos.length > 1 && total !== null && <Text style={styles.count} testID="viewer-count">{at + 1} / {Math.max(total, photos.length)}</Text>}
            <View style={styles.side} />
          </View>
          <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, space[4]) }]}>
            <Text style={styles.meta} testID="viewer-meta">{[owner, when].filter(Boolean).join(' · ')}</Text>
            <View style={styles.actions}>
              {actions?.(photo).map(({ key, ...action }) => <Action key={key} testID={`btn-viewer-${key}`} {...action} />)}
              <Action icon={Download} label="저장" onPress={() => { void save(photo); }} disabled={busy !== null} busy={busy === 'save'} testID="btn-viewer-save" />
              {onMakeCover && (
                <Action
                  icon={Star} label={isCover ? '대표 사진이에요' : '대표 사진'} on={isCover} disabled={isCover || busy !== null} busy={busy === 'cover'} testID="btn-viewer-cover"
                  onPress={() => { void run('cover', async () => { await attempt(() => onMakeCover(photo)); return '대표 사진으로 걸었어요'; }, '저장하지 못했어요'); }}
                />
              )}
              {canDelete && <Action icon={Trash2} label="지우기" onPress={() => confirmDelete(photo)} disabled={busy !== null} busy={busy === 'delete'} testID="btn-viewer-delete" />}
            </View>
          </View>
        </>
      )}
      {note !== null && <View style={[styles.note, { bottom: Math.max(insets.bottom, space[4]) + size.touch * 2.6 }]} pointerEvents="none"><Text style={styles.noteText} accessibilityLiveRegion="polite">{note}</Text></View>}
    </View>
  );
}

function dayText(at: Date): string {
  const [y, m, d] = toKSTYMD(at).split('-').map(Number);
  return `${y === Number(toKSTYMD(new Date()).slice(0, 4)) ? '' : `${y}년 `}${m}월 ${d}일`;
}

function Action({ icon: Icon, label, on = false, onPress, disabled = false, busy = false, testID }: Omit<ViewerAction, 'key'> & { disabled?: boolean; busy?: boolean; testID: string }) {
  return (
    <Pressable
      testID={testID} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected: on }}
      style={({ pressed }) => [styles.action, (pressed || (disabled && !on)) && styles.dim]}
    >
      {busy ? <ActivityIndicator color={white} size="small" /> : <Icon size={size.icon.md} color={white} strokeWidth={1.8} fill={on ? white : 'none'} />}
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

interface PageProps {
  photo: ViewerPhoto; width: number; height: number;
  drag: { value: number };
  onTap: () => void; onZoom: (photoId: string | null) => void; onClose: () => void;
}

/** 사진 한 장. 두 손가락으로 확대, 두 번 눌러 확대·축소, 확대하지 않았을 때 아래로 끌면 닫힌다. */
const Page = memo(function Page({ photo, width, height, drag, onTap, onZoom, onClose }: PageProps) {
  const { uri, failed, retry } = usePhoto(photo.source);
  const [zoomed, setZoomed] = useState(false);
  const scale = useSharedValue(1);
  const base = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const fromX = useSharedValue(0);
  const fromY = useSharedValue(0);
  const settle = useCallback((next: boolean) => { setZoomed(next); onZoom(next ? photo.id : null); }, [onZoom, photo.id]);

  const gesture = useMemo(() => {
    /** 확대한 사진이 화면 밖으로 완전히 나가지 않게 잡는다 */
    const limit = (v: number, full: number, s: number) => {
      'worklet';
      const room = (full * (s - 1)) / 2;
      return Math.min(room, Math.max(-room, v));
    };
    const reset = () => {
      'worklet';
      scale.value = withTiming(1); base.value = 1; x.value = withTiming(0); y.value = withTiming(0);
      scheduleOnRN(settle, false);
    };
    const pinch = Gesture.Pinch()
      .onStart(() => { base.value = scale.value; })
      .onUpdate(e => { scale.value = Math.min(MAX_ZOOM, Math.max(0.8, base.value * e.scale)); })
      .onEnd(() => {
        if (scale.value <= 1.05) { reset(); return; }
        base.value = scale.value;
        x.value = withTiming(limit(x.value, width, scale.value)); y.value = withTiming(limit(y.value, height, scale.value));
        scheduleOnRN(settle, true);
      });
    const move = Gesture.Pan().enabled(zoomed).averageTouches(true)
      .onStart(() => { fromX.value = x.value; fromY.value = y.value; })
      .onUpdate(e => {
        x.value = limit(fromX.value + e.translationX, width, scale.value);
        y.value = limit(fromY.value + e.translationY, height, scale.value);
      });
    const pull = Gesture.Pan().enabled(!zoomed).maxPointers(1).activeOffsetY(14).failOffsetY(-14).failOffsetX([-14, 14])
      .onUpdate(e => { drag.value = Math.max(0, e.translationY); y.value = drag.value; })
      .onEnd(e => {
        if (e.translationY > CLOSE_AT || e.velocityY > 900) { scheduleOnRN(onClose); return; }
        drag.value = withTiming(0); y.value = withTiming(0);
      });
    const twice = Gesture.Tap().numberOfTaps(2).onEnd(e => {
      if (scale.value > 1.05) { reset(); return; }
      scale.value = withTiming(DOUBLE_TAP_ZOOM); base.value = DOUBLE_TAP_ZOOM;
      x.value = withTiming(limit((width / 2 - e.x) * (DOUBLE_TAP_ZOOM - 1), width, DOUBLE_TAP_ZOOM));
      y.value = withTiming(limit((height / 2 - e.y) * (DOUBLE_TAP_ZOOM - 1), height, DOUBLE_TAP_ZOOM));
      scheduleOnRN(settle, true);
    });
    const once = Gesture.Tap().maxDistance(8).onEnd(() => { scheduleOnRN(onTap); });
    return Gesture.Race(Gesture.Simultaneous(pinch, move), pull, Gesture.Exclusive(twice, once));
  }, [zoomed, width, height, scale, base, x, y, fromX, fromY, drag, settle, onTap, onClose]);

  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={{ width, height }} testID={`viewer-photo-${photo.id}`} accessibilityLabel="사진" collapsable={false}>
        <Animated.View style={[styles.fill, moved]}>
          {/* 두 장을 겹친다. 한 장의 주소만 바꾸면 흐리게 하는 일이 늦게 끝나 큰 사진을 덮을 때가 있다. */}
          {photo.thumb && <Picture source={{ uri: photo.thumb }} style={[StyleSheet.absoluteFill, failed && styles.faint]} resizeMode="contain" blurRadius={6} testID="viewer-thumb" />}
          {uri && <Picture source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" testID="viewer-large" />}
        </Animated.View>
        {!uri && (
          <View style={styles.center} pointerEvents="box-none">
            {failed ? (
              <View style={styles.failed}>
                <Text style={styles.failedText}>사진을 불러오지 못했어요</Text>
                <Pressable onPress={retry} accessibilityRole="button" style={styles.retry} testID="viewer-retry"><Text style={styles.retryText}>다시 시도</Text></Pressable>
              </View>
            ) : <ActivityIndicator color={white} />}
          </View>
        )}
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  fill:       { flex: 1 },
  backdrop:   { backgroundColor: black },
  faint:      { opacity: 0.3 },
  dim:        { opacity: 0.4 },
  center:     { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  failed:     { alignItems: 'center', gap: space[1] },
  failedText: { ...typography.caption, color: white },
  retry:      { minHeight: size.touch, paddingHorizontal: space[4], justifyContent: 'center' },
  retryText:  { ...typography.caption, color: white, textDecorationLine: 'underline' },
  top:        { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[2], experimental_backgroundImage: `linear-gradient(to bottom, ${scrim.strong}, ${scrim.clear})` },
  side:       { width: size.touch },
  count:      { ...typography.caption, color: white },
  bottom:     { position: 'absolute', bottom: 0, left: 0, right: 0, paddingTop: space[8], paddingHorizontal: space[5], gap: space[2], experimental_backgroundImage: `linear-gradient(to top, ${scrim.strong}, ${scrim.clear})` },
  meta:       { ...typography.caption, color: white, textAlign: 'center' },
  actions:    { flexDirection: 'row', justifyContent: 'center', gap: space[6] },
  action:     { minWidth: size.touch, minHeight: size.touch, alignItems: 'center', justifyContent: 'center', gap: space[1] },
  actionText: { ...typography.tiny, color: white },
  note:       { position: 'absolute', alignSelf: 'center', backgroundColor: scrim.strong, borderRadius: radius.pill, paddingHorizontal: space[4], paddingVertical: space[2] },
  noteText:   { ...typography.caption, color: white },
});
