import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { radius, size } from '../../design-system/tokens';
import { LargePhoto } from '../LargePhoto';
import { PhotoViewer, ViewerPhoto } from '../PhotoViewer';

/** 시트 안의 사진 한 장. 누르면 전체 화면으로 본다. */
export function RecordPhoto({ photo }: { photo: ViewerPhoto }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable testID="record-photo" onPress={() => setOpen(true)} accessibilityRole="imagebutton" accessibilityLabel="사진 크게 보기">
        <LargePhoto source={photo.source} thumb={photo.thumb ?? null} style={styles.photo} />
      </Pressable>
      <PhotoViewer photos={[photo]} startId={open ? photo.id : null} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({ photo: { width: '100%', height: size.cover, borderRadius: radius.lg } });
