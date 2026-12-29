import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Picture } from './Picture';
import { Text } from './Text';
import { useColors } from './ThemeContext';
import { Colors } from './themes';
import { avatarTones, radius, size as sizes, typography, white } from './tokens';

export interface AvatarPerson {
  name: string;
  photo?: string | null;
  /** 사진이 없을 때 쓰는 원의 색. 두 사람이 서로 다른 색을 쓴다. */
  tone?: 0 | 1;
}

type AvatarSize = keyof typeof sizes.avatar;

/** 프로필. 사진이 없으면 이름 첫 글자를 색 원에 넣는다. */
export function Avatar({ person, size = 'md', ring = false }: { person: AvatarPerson; size?: AvatarSize; ring?: boolean }) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const d = sizes.avatar[size];
  const round = { width: d, height: d, borderRadius: radius.pill };

  return (
    <View style={[round, ring && styles.ring]} accessibilityLabel={`${person.name} 프로필`}>
      {person.photo ? (
        <Picture source={{ uri: person.photo }} style={[round, styles.photo]} />
      ) : (
        <View style={[round, styles.initial, { backgroundColor: avatarTones[person.tone ?? 0] }]}>
          <Text style={[styles.letter, { fontSize: d * 0.42, lineHeight: d * 0.56 }]} allowFontScaling={false}>
            {[...person.name.trim()][0] ?? '?'}
          </Text>
        </View>
      )}
    </View>
  );
}

/** 겹친 프로필 둘 */
export function AvatarPair({ people, size = 'sm' }: { people: [AvatarPerson, AvatarPerson]; size?: AvatarSize }) {
  return (
    <View style={pairStyles.row}>
      <Avatar person={people[0]} size={size} ring />
      <View style={{ marginLeft: -sizes.avatar[size] * 0.28 }}>
        <Avatar person={people[1]} size={size} ring />
      </View>
    </View>
  );
}

const pairStyles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' } });

const makeStyles = (colors: Colors) => StyleSheet.create({
  photo:   { backgroundColor: colors.bg.subtle },
  initial: { alignItems: 'center', justifyContent: 'center' },
  letter:  { fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight, color: white },
  // 겹칠 때 경계가 보이도록 바탕색 테를 두른다. 크기는 그대로라 안쪽으로 겹친다.
  ring:    { borderWidth: 2, borderColor: colors.bg.base, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
