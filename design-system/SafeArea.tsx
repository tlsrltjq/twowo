import { Platform, StyleSheet, View, ViewProps } from 'react-native';
import { Edge, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

interface SafeAreaProps extends ViewProps {
  /** 비워 둘 쪽. 적지 않으면 네 쪽 모두 */
  edges?: readonly Edge[];
}

const ALL: readonly Edge[] = ['top', 'right', 'bottom', 'left'];

/**
 * 시계와 아래 막대를 피해 그리는 화면의 맨 바깥. style 에 padding 을 함께 주지 않는다.
 * Android 의 SafeAreaView 는 한 번 그린 뒤에야 자리를 비워, 화면을 열 때마다 머리말이 시계와 겹쳤다가 내려온다.
 * 그래서 이미 아는 값으로 처음부터 비워 둔다.
 */
export function SafeArea({ edges = ALL, ...rest }: SafeAreaProps) {
  return Platform.OS === 'ios' ? <SafeAreaView edges={edges} {...rest} /> : <Padded edges={edges} {...rest} />;
}

function Padded({ edges = ALL, style, ...rest }: SafeAreaProps) {
  const insets = useSafeAreaInsets();
  const room = (edge: Edge) => (edges.includes(edge) ? insets[edge] : 0);
  return <View style={StyleSheet.compose(style, { paddingTop: room('top'), paddingRight: room('right'), paddingBottom: room('bottom'), paddingLeft: room('left') })} {...rest} />;
}
