import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSubmit } from '../../components/useSubmit';
import { useLive, usePages } from '../../core/firestore-hooks';
import { Member, useMembers } from '../../core/members';
import { useAuthStore } from '../../core/stores/auth.store';
import { formatDayLong } from '../../core/utils/date';
import { eulReul, iGa } from '../../core/utils/josa';
import { useTodayKST } from '../../core/utils/useToday';
import { Avatar } from '../../design-system/Avatar';
import { Button } from '../../design-system/Button';
import { LoadFailed, SaveFailed } from '../../design-system/LoadFailed';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { SectionHeader } from '../../design-system/SectionHeader';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { hairline, radius, size, space, textScale, typography } from '../../design-system/tokens';
import { getGratitudeHistory, GratitudeDay, GratitudeEntry, MESSAGE_MAX, setTodayGratitude, subscribeGratitude } from './index';

type Styles = ReturnType<typeof makeStyles>;

export default function GratitudeScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner, error: membersFailed, retry: retryMembers } = useMembers();
  const today = useTodayKST();

  const key = (uid: string) => (coupleId && uid ? `gratitude:${coupleId}:${uid}:${today}` : null);
  const mine = useLive<GratitudeEntry | null>(key(me.uid), (next, fail) => subscribeGratitude(coupleId!, me.uid, today, next, fail));
  const theirs = useLive<GratitudeEntry | null>(key(partner.uid), (next, fail) => subscribeGratitude(coupleId!, partner.uid, today, next, fail));
  const history = usePages<GratitudeDay, string>(coupleId && partner.uid ? `gratitude-history:${coupleId}:${today}` : null, async cursor => {
    const page = await getGratitudeHistory(coupleId!, [me.uid, partner.uid], cursor ?? today);
    return { items: page.days, next: page.next };
  });

  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const { busy: saving, failed, submit, clear } = useSubmit('daily-gratitude');
  const stopEditing = () => { setEditing(false); setDraft(''); clear(); };
  const save = () => {
    if (coupleId && draft.trim()) void submit(() => setTodayGratitude({ coupleId, userId: me.uid, message: draft }), stopEditing);
  };

  const written = mine.data ?? null;
  const partnerWrote = Boolean(theirs.data);
  const readFailed = membersFailed || mine.failed || theirs.failed;

  return (
    <SafeAreaView testID="screen-daily-gratitude" style={styles.screen} edges={['top']}>
      <ScreenHeader title="오늘의 고마움" onBack={() => router.back()} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          data={history.items}
          keyExtractor={d => d.date}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          onEndReached={history.loadMore}
          ListHeaderComponent={
            <View style={styles.today}>
              {readFailed ? <LoadFailed onRetry={() => { if (membersFailed) retryMembers(); mine.retry(); theirs.retry(); }} />
                : mine.data === undefined || theirs.data === undefined ? <SkeletonBlock lines={3} /> : (
                  <>
                    {!written || editing ? (
                      <View style={styles.form}>
                        <TextInput
                          maxFontSizeMultiplier={textScale.body} testID="input-gratitude"
                          value={draft} onChangeText={setDraft} maxLength={MESSAGE_MAX} multiline editable={!saving} autoFocus={editing}
                          placeholder={`오늘 ${partner.name}에게 고마웠던 일`} placeholderTextColor={colors.text.muted}
                          accessibilityLabel={`오늘 ${partner.name}에게 고마웠던 일`} style={styles.input}
                        />
                        <Text style={styles.count}>{draft.length}/{MESSAGE_MAX}</Text>
                        {failed && <SaveFailed />}
                        <Button
                          testID="btn-gratitude-save" onPress={save} loading={saving} disabled={!draft.trim()}
                          label={editing ? '고치기' : partnerWrote ? `적고 ${partner.name} 글 보기` : '적기'}
                        />
                        {editing && <Button testID="btn-gratitude-cancel" label="그만두기" variant="secondary" onPress={stopEditing} disabled={saving} />}
                      </View>
                    ) : <Entry person={me} text={written.message} styles={styles} onEdit={() => { setDraft(written.message); setEditing(true); }} testID="gratitude-mine" />}

                    {written && theirs.data ? <Entry person={partner} text={theirs.data.message} styles={styles} testID="gratitude-partner" />
                      : written ? <Text style={styles.wait}>{iGa(partner.name)} 적으면 같이 보여요</Text>
                      : theirs.data ? <Hidden person={partner} styles={styles} colors={colors} />
                      : <Text style={styles.wait}>{partner.name}도 아직이에요</Text>}
                  </>
                )}
              {(history.items.length > 0 || history.failed) && <SectionHeader title="지난 고마움" />}
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.day} testID={`day-${item.date}`}>
              <Text style={styles.dayLabel}>{formatDayLong(item.date, today)}</Text>
              {[me, partner].map(person => {
                const entry = item.entries.find(e => e.userId === person.uid);
                return entry && (
                  <View key={person.uid} style={styles.line}>
                    <Avatar person={person} size="sm" />
                    <Text style={styles.lineText}>{entry.message}</Text>
                  </View>
                );
              })}
            </View>
          )}
          ListFooterComponent={
            history.failed ? <LoadFailed onRetry={history.retry} testID="history-failed" />
              : history.loading || history.more ? <View style={styles.more}><SkeletonBlock lines={2} /></View> : null
          }
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Entry({ person, text, styles, onEdit, testID }: { person: Member; text: string; styles: Styles; onEdit?: () => void; testID: string }) {
  return (
    <View style={styles.entry} testID={testID}>
      <View style={styles.who}>
        <Avatar person={person} size="sm" />
        <Text style={styles.name}>{person.name}</Text>
        {onEdit && (
          <Pressable testID="btn-gratitude-edit" accessibilityRole="button" onPress={onEdit} style={styles.edit}><Text style={styles.editText}>고치기</Text></Pressable>
        )}
      </View>
      <Text style={styles.message}>{text}</Text>
    </View>
  );
}

/** 상대가 먼저 적었고 나는 아직일 때. 글자 수를 짐작할 수 없게 늘 같은 모양의 회색 줄로 가린다. */
function Hidden({ person, styles, colors }: { person: Member; styles: Styles; colors: Colors }) {
  return (
    <View style={[styles.entry, styles.hidden]} testID="gratitude-hidden">
      <View style={styles.who}>
        <Avatar person={person} size="sm" />
        <Text style={[styles.name, styles.fill]}>{iGa(person.name)} 먼저 적었어요 · 내가 적으면 열려요</Text>
        <Lock size={size.icon.sm} color={colors.accent.primary} strokeWidth={2} accessibilityLabel={`${eulReul(`${person.name}의 글`)} 가려 두었어요`} />
      </View>
      <View style={styles.bar} /><View style={[styles.bar, styles.barShort]} />
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:   { flex: 1, backgroundColor: colors.bg.base },
  fill:     { flex: 1 },
  body:     { paddingHorizontal: space[5], paddingBottom: space[8] },
  today:    { gap: space[5], paddingTop: space[2] },
  form:     { gap: space[2] },
  input:    { ...typography.title3, lineHeight: undefined, color: colors.text.primary, minHeight: size.touch * 2, textAlignVertical: 'top', borderBottomWidth: 1, borderBottomColor: colors.border.strong, paddingVertical: space[2] },
  count:    { ...typography.tiny, color: colors.text.muted, alignSelf: 'flex-end' },
  entry:    { gap: space[2] },
  hidden:   { backgroundColor: colors.bg.subtle, borderRadius: radius.lg, padding: space[4], gap: space[3] },
  bar:      { height: space[3], borderRadius: radius.sm, backgroundColor: colors.border.strong },
  barShort: { width: '60%' },
  who:      { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  name:     { ...typography.caption, color: colors.text.secondary },
  edit:     { marginLeft: 'auto', minHeight: size.touch, justifyContent: 'center', paddingLeft: space[3] },
  editText: { ...typography.caption, color: colors.text.secondary },
  message:  { ...typography.title3, color: colors.text.primary },
  wait:     { ...typography.body, color: colors.text.muted },
  day:      { paddingVertical: space[4], gap: space[2], borderBottomWidth: hairline, borderBottomColor: colors.border.subtle },
  dayLabel: { ...typography.label, color: colors.text.muted },
  line:     { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  lineText: { ...typography.body, color: colors.text.primary, flex: 1 },
  more:     { paddingVertical: space[4] },
});
