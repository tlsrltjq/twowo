import { create } from 'zustand';

export type PhotoSource = 'album' | 'camera' | 'remove';
export const PHOTO_SOURCE_LABEL: Record<PhotoSource, string> = { album: '앨범에서 고르기', camera: '사진 찍기', remove: '사진 빼기' };

interface Asking { sources: PhotoSource[]; answer: (source: PhotoSource | null) => void }

/** Android 에서 묻는 중인 것. 없으면 null. `components/PhotoSourceSheet`가 보고 시트를 띄운다. */
export const usePhotoSourceAsking = create<{ asking: Asking | null }>(() => ({ asking: null }));

/** 사진을 어디서 가져올지 앱의 시트로 묻는다. Android 의 시스템 창은 단추를 세 개까지만 보여 준다. 그만두면 null. */
export function askPhotoSource(sources: PhotoSource[]): Promise<PhotoSource | null> {
  usePhotoSourceAsking.getState().asking?.answer(null);
  return new Promise(resolve => {
    const answer = (source: PhotoSource | null) => { usePhotoSourceAsking.setState({ asking: null }); resolve(source); };
    usePhotoSourceAsking.setState({ asking: { sources, answer } });
  });
}
