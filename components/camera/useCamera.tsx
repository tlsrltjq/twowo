import { CameraView, useCameraPermissions } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { Images, RefreshCcw, X } from 'lucide-react-native';
import { ReactNode, useCallback, useRef, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PickedPhoto, pickPhotos } from '../../core/photos/pick';
import { Button } from '../../design-system/Button';
import { haptic } from '../../design-system/haptics';
import { IconButton } from '../../design-system/IconButton';
import { Spinner } from '../../design-system/Spinner';
import { Text } from '../../design-system/Text';
import { black, radius, size, space, typography, white } from '../../design-system/tokens';

type Done = (photo: PickedPhoto | null) => void;

/**
 * 바로 찍는 카메라. open() 은 찍거나 앨범에서 고른 사진을, 그만두면 null 을 돌려준다.
 * element 를 화면 끝에 함께 그린다.
 */
export function useCamera(): { open: () => Promise<PickedPhoto | null>; element: ReactNode } {
  const [visible, setVisible] = useState(false);
  const waiting = useRef<Done | null>(null);

  const open = useCallback(() => new Promise<PickedPhoto | null>(resolve => {
    waiting.current?.(null);
    waiting.current = resolve;
    setVisible(true);
  }), []);
  const finish = useCallback<Done>(photo => {
    setVisible(false);
    waiting.current?.(photo);
    waiting.current = null;
  }, []);

  return {
    open,
    element: (
      <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => finish(null)}>
        {visible && <Camera onDone={finish} />}
      </Modal>
    ),
  };
}

function Camera({ onDone }: { onDone: Done }) {
  const insets = useSafeAreaInsets();
  const [permission, request] = useCameraPermissions();
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const camera = useRef<CameraView>(null);

  const shoot = async () => {
    if (!ready || taking) return;
    setTaking(true); setProblem(null);
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 1 });
      if (!photo) throw new Error('사진이 비어 있음');
      haptic.light();
      onDone({ uri: photo.uri, width: photo.width, height: photo.height });
    } catch (error) {
      console.error('[camera] 찍지 못했어요', error);
      setProblem('찍지 못했어요. 다시 눌러 주세요');
      setTaking(false);
    }
  };

  const fromAlbum = async () => {
    try {
      const [photo] = await pickPhotos();
      if (photo) onDone(photo);
    } catch (error) {
      console.error('[camera] 앨범을 열지 못했어요', error);
      setProblem('앨범을 열지 못했어요');
    }
  };

  const allowed = permission?.granted === true;
  return (
    <View style={styles.screen} testID="screen-camera">
      <StatusBar style="light" />
      {allowed ? (
        <CameraView
          ref={camera} style={StyleSheet.absoluteFill} facing={facing} onCameraReady={() => setReady(true)}
          onMountError={() => setProblem('카메라를 열지 못했어요')}
        />
      ) : permission ? (
        <View style={styles.ask}>
          <Text style={styles.askTitle}>{permission.canAskAgain ? '카메라로 바로 찍어 올려요' : '설정에서 카메라를 허용해 주세요'}</Text>
          <Text style={styles.askText}>찍은 사진은 두 사람만 볼 수 있어요. 앨범에서 고를 수도 있어요.</Text>
          <Button
            testID="btn-camera-allow" label={permission.canAskAgain ? '계속' : '설정 열기'}
            onPress={() => { void (permission.canAskAgain ? request() : Linking.openSettings()); }}
          />
        </View>
      ) : <View style={styles.ask}><Spinner color={white} /></View>}

      <View style={[styles.top, { top: insets.top }]}>
        <IconButton icon={X} label="닫기" onPress={() => onDone(null)} color={white} size="lg" testID="btn-camera-close" />
      </View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, space[5]) + space[3] }]}>
        {problem !== null && <Text style={styles.problem} accessibilityLiveRegion="polite">{problem}</Text>}
        <View style={styles.controls}>
          <IconButton icon={Images} label="앨범에서 고르기" onPress={() => { void fromAlbum(); }} color={white} size="lg" disabled={taking} testID="btn-camera-album" />
          {allowed ? (
            <Pressable
              testID="btn-camera-shoot" onPress={() => { void shoot(); }} disabled={!ready || taking} accessibilityRole="button" accessibilityLabel="찍기"
              style={({ pressed }) => [styles.shutter, (pressed || taking || !ready) && styles.dim]}
            ><View style={styles.shutterInner} /></Pressable>
          ) : <View style={styles.side} />}
          {allowed
            ? <IconButton icon={RefreshCcw} label="앞뒤 카메라 바꾸기" onPress={() => setFacing(f => (f === 'back' ? 'front' : 'back'))} color={white} size="lg" disabled={taking} testID="btn-camera-flip" />
            : <View style={styles.side} />}
        </View>
      </View>
    </View>
  );
}

const SHUTTER = size.touch + space[6];

const styles = StyleSheet.create({
  screen:       { flex: 1, backgroundColor: black },
  ask:          { flex: 1, justifyContent: 'center', padding: space[8], gap: space[3] },
  askTitle:     { ...typography.title2, color: white },
  askText:      { ...typography.body, color: white, opacity: 0.7, marginBottom: space[3] },
  top:          { position: 'absolute', left: space[2] },
  bottom:       { position: 'absolute', left: 0, right: 0, bottom: 0, gap: space[4] },
  problem:      { ...typography.caption, color: white, textAlign: 'center' },
  controls:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  shutter:      { width: SHUTTER, height: SHUTTER, borderRadius: radius.pill, borderWidth: 3, borderColor: white, padding: space[1] },
  shutterInner: { flex: 1, borderRadius: radius.pill, backgroundColor: white },
  dim:          { opacity: 0.4 },
  side:         { width: size.touch },
});
