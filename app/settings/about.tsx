import { router } from 'expo-router';
import { useMemo } from 'react';
import { Linking, ScrollView, StyleSheet } from 'react-native';

import { APP_VERSION, SUPPORT_EMAIL } from '../../core/config/about';
import { showAlert } from '../../core/utils/alert';
import { Row } from '../../design-system/Row';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { space } from '../../design-system/tokens';

/** 메일 앱이 없으면 주소라도 알려 준다. */
const contact = () => { Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('둘다좋아 문의')}`).catch(() => showAlert('메일 앱을 열지 못했어요', `${SUPPORT_EMAIL} 로 보내 주세요`)); };

export default function AboutScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <SafeArea style={styles.screen} edges={['top']} testID="screen-about">
      <ScreenHeader title="앱 정보" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body}>
        <Row title="버전" right={APP_VERSION} />
        <Row testID="btn-contact" title="문의하기" chevron onPress={contact} />
        <Row testID="btn-terms" title="이용약관" chevron onPress={() => router.push('/legal/terms')} />
        <Row testID="btn-privacy" title="개인정보 처리방침" chevron onPress={() => router.push('/legal/privacy')} />
        <Row testID="btn-licenses" title="오픈소스 라이선스" chevron last onPress={() => router.push('/legal/licenses')} />
      </ScrollView>
    </SafeArea>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.base },
  body:   { paddingHorizontal: space[5], paddingBottom: space[10] },
});
