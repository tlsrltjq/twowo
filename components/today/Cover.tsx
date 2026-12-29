import { useMemo } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMembers } from '../../core/members';
import { daysBetween, formatDayLong } from '../../core/utils/date';
import { Avatar, AvatarPair } from '../../design-system/Avatar';
import { Skeleton } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { scrim, size, space, typography, white } from '../../design-system/tokens';
import { CoverImage } from '../profile/CoverImage';

interface CoverProps {
  today: string;
  /** 커버의 글이 시작하는 높이를 알린다. 화면을 올려 글이 시계에 닿는 때를 아는 데 쓴다. */
  onTexts: (y: number) => void;
}

/** 오늘 탭 맨 위. 커버 사진 위에 날짜와 함께한 일수, 두 프로필. 사진이 없으면 두 프로필을 크게 둔다. */
export function Cover({ today, onTexts }: CoverProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { me, partner, couple, since, loading } = useMembers();
  const photo = couple?.coverPhoto ?? null;
  const days = since === null ? null : daysBetween(since, today) + 1;
  // 켜고 나서 기기에 남은 값을 읽기까지의 한순간. 모르는 채로 그리면 "상"과 "나"가 스쳐 가고, 커버가 나오면서 아래가 밀린다.
  if (loading) return <View testID="cover-waiting"><Skeleton height={size.cover + insets.top} style={styles.waiting} /></View>;
  const first = { testID: 'cover-texts', onLayout: (e: LayoutChangeEvent) => onTexts(e.nativeEvent.layout.y) };
  const texts = (
    <View>
      <Text style={[styles.date, photo && styles.onPhoto]}>{formatDayLong(today, today)}</Text>
      {days !== null && <Text style={[styles.days, photo && styles.onPhoto]} testID="cover-days">{days}일째</Text>}
    </View>
  );

  if (!photo) {
    return (
      <View style={[styles.plain, { paddingTop: insets.top + space[5] }]} testID="cover-empty">
        <View {...first} style={styles.pair}><Avatar person={partner} size="lg" /><Avatar person={me} size="lg" /></View>
        {texts}
      </View>
    );
  }
  return (
    <View style={{ height: size.cover + insets.top }} testID="cover">
      <CoverImage cover={photo} />
      <View style={[StyleSheet.absoluteFill, styles.shade]} />
      <View {...first} style={styles.bottom}>
        {texts}
        <AvatarPair people={[partner, me]} />
      </View>
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  date:    { ...typography.label, color: colors.text.secondary },
  days:    { ...typography.display, color: colors.text.primary },
  onPhoto: { color: white },
  waiting: { borderRadius: 0 },
  plain:   { paddingHorizontal: space[5], paddingBottom: space[2], gap: space[4] }, // 끊김 띠가 바로 아래에 붙는다
  pair:    { flexDirection: 'row', gap: space[3] },
  // 위쪽은 상태 막대의 시계가, 아래쪽은 날짜와 일수가 읽히게 어둡게 한다.
  shade:   { experimental_backgroundImage: `linear-gradient(to bottom, ${scrim.soft} 0%, ${scrim.clear} 35%, ${scrim.clear} 45%, ${scrim.strong} 100%)` },
  bottom:  { position: 'absolute', left: space[5], right: space[5], bottom: space[4], flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
});
