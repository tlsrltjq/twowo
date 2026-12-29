import { RefObject, useEffect } from 'react';
import { FlatList } from 'react-native';

/**
 * 옆으로 한 장씩 넘기는 목록에서 보던 끝 장이 없어지면 남은 끝 장으로 옮긴다.
 * Android 의 가로 목록은 내용이 짧아져도 자리가 그대로라, 옮기지 않으면 빈 화면이 보인다.
 */
export function useStayOnPage<T>(list: RefObject<FlatList<T> | null>, index: number, count: number, width: number): void {
  useEffect(() => {
    if (count > 0 && index >= count) list.current?.scrollToOffset({ offset: (count - 1) * width, animated: false });
  }, [list, index, count, width]);
}
