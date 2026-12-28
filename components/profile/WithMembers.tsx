import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useMembers } from '../../core/members';
import { LoadFailed } from '../../design-system/LoadFailed';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { space } from '../../design-system/tokens';

/** 두 사람의 정보를 읽어야 쓸 수 있는 폼을 감싼다. 읽는 동안과 읽지 못했을 때는 그 자리에 까닭을 둔다. padded 는 폼이 제 여백을 가진 경우. */
export function WithMembers({ children, padded = false }: { children: ReactNode; padded?: boolean }) {
  const { loading, error, retry } = useMembers();
  if (!loading && !error) return children;
  return <View style={padded && styles.padded}>{error ? <LoadFailed onRetry={retry} testID="members-failed" /> : <SkeletonBlock />}</View>;
}

const styles = StyleSheet.create({ padded: { padding: space[5] } });
