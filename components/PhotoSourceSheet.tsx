import { Camera, ImageMinus, Images } from 'lucide-react-native';
import { View } from 'react-native';

import { PHOTO_SOURCE_LABEL, PhotoSource, usePhotoSourceAsking } from '../core/photos/source';
import type { LucideIcon } from '../design-system/IconButton';
import { Sheet } from '../design-system/Sheet';
import { SheetAction } from '../design-system/SheetAction';

const ICON: Record<PhotoSource, LucideIcon> = { album: Images, camera: Camera, remove: ImageMinus };

/** Android 에서 사진을 어디서 가져올지 고르는 시트. 어느 화면이든 그 위에 뜨도록 앱의 맨 바깥에 하나만 둔다. iPhone 은 시스템 메뉴를 쓴다. */
export function PhotoSourceSheet() {
  const asking = usePhotoSourceAsking(s => s.asking);
  return (
    <Sheet visible={asking !== null} onClose={() => asking?.answer(null)} testID="sheet-photo-source">
      <View>
        {asking?.sources.map(source => (
          <SheetAction key={source} testID={`photo-source-${source}`} icon={ICON[source]} label={PHOTO_SOURCE_LABEL[source]} danger={source === 'remove'} onPress={() => asking.answer(source)} />
        ))}
      </View>
    </Sheet>
  );
}
