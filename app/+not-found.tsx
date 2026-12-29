import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { goBack } from '../components/goBack';
import { EmptyState } from '../design-system/EmptyState';
import { SafeArea } from '../design-system/SafeArea';
import { ScreenHeader } from '../design-system/ScreenHeader';
import { useColors } from '../design-system/ThemeContext';
import { Colors } from '../design-system/themes';

/** 앱에 없는 주소로 열렸을 때(잘못된 링크). 이 파일이 없으면 Expo Router 의 영어 화면이 나온다. */
export default function NotFoundScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <SafeArea testID="screen-not-found" style={styles.screen} edges={['top']}>
      <ScreenHeader onBack={goBack} />
      <EmptyState title="앱에 없는 화면이에요" action={{ label: '돌아가기', onPress: goBack }} />
    </SafeArea>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.bg.base } });
