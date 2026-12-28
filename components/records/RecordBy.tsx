import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useMembers } from '../../core/members';
import { Avatar } from '../../design-system/Avatar';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { space, typography } from '../../design-system/tokens';

/** 누가 했는지 프로필과 함께 적는 한 줄. 두 사람이 아니면 그리지 않는다. */
export function RecordBy({ uid, say }: { uid: string | undefined; say: (name: string) => string }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { me, partner } = useMembers();
  const who = [me, partner].find(m => m.uid === uid);
  return who ? <View style={styles.row}><Avatar person={who} size="sm" /><Text style={styles.text}>{say(who.name)}</Text></View> : null;
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  row:  { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  text: { ...typography.caption, color: colors.text.secondary, flexShrink: 1 },
});
