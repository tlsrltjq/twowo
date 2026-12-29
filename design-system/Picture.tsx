import { Image, ImageProps } from 'react-native';

/** 앱의 모든 사진. 그대로 쓰면 Android 가 한 장마다 0.3초에 걸쳐 천천히 나타낸다. iPhone 처럼 바로 보이게 한다. */
export function Picture(props: ImageProps) {
  return <Image fadeDuration={0} {...props} />;
}
