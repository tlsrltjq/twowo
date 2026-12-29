import { router } from 'expo-router';
import { Camera, Heart, Plus, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useCamera } from '../../components/camera/useCamera';
import { PhotoViewer, ViewerAction, ViewerPhoto } from '../../components/PhotoViewer';
import { useAttempt } from '../../components/useAttempt';
import { useLive } from '../../core/firestore-hooks';
import { useMembers } from '../../core/members';
import { PhotoImage } from '../../core/photos/PhotoImage';
import { useAuthStore } from '../../core/stores/auth.store';
import { addDaysYMD, daysBetween, toKSTYMD, weekdayOf } from '../../core/utils/date';
import { useHourKST, useTodayKST } from '../../core/utils/useToday';
import { Avatar } from '../../design-system/Avatar';
import { Chip } from '../../design-system/Chip';
import { haptic } from '../../design-system/haptics';
import { LoadFailed, SaveFailed } from '../../design-system/LoadFailed';
import { Picture } from '../../design-system/Picture';
import { SafeArea } from '../../design-system/SafeArea';
import { ScreenHeader } from '../../design-system/ScreenHeader';
import { Skeleton } from '../../design-system/Skeleton';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, scrim, size, space, typography, white } from '../../design-system/tokens';
import { deleteFood, FoodLog, Meal, MEAL_LABEL, MEAL_TYPES, mealAt, MealType, setFoodHeart, subscribeFoodDay } from './index';
import { MealUpload, useMealUploads } from './useMealUploads';

type Styles = ReturnType<typeof makeStyles>;

/** 사진 보기가 닫히는 동안에는 iOS 가 다른 화면을 띄우지 못한다 */
const MODAL_GAP_MS = 400;
/** 연결한 지 얼마 안 됐어도 한 주는 돌아볼 수 있게 한다 */
const MIN_DAYS = 7;

export default function DailyFoodScreen() {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const coupleId = useAuthStore(s => s.coupleId);
  const { me, partner, couple } = useMembers();
  const today = useTodayKST();
  const nowMeal = mealAt(useHourKST());
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked !== null && picked <= today ? picked : today;
  const isToday = day === today;
  const [viewing, setViewing] = useState<string | null>(null);
  /** 저장하지 못한 하트. 놓아 준 저장이 나중에 닿을 수 있어, 다시 누르면 뒤집지 않고 하려던 대로 다시 저장한다. */
  const [unsaved, setUnsaved] = useState<{ id: string; on: boolean } | null>(null);
  const camera = useCamera();
  const attempt = useAttempt();
  const { uploads, upload, retry, discard } = useMealUploads(day);

  const live = useLive<FoodLog[]>(coupleId && `food:${coupleId}:${day}`, (next, fail) => subscribeFoodDay(coupleId!, day, next, fail));
  const logs = live.data ?? [];
  const find = (uid: string, meal: MealType) => logs.find(l => l.userId === uid && l.mealType === meal);
  const extras = logs.filter(l => l.mealType === 'extra');
  const pendingExtras = uploads.filter(u => u.meal === 'extra');

  const dates = useMemo(() => {
    const back = couple ? daysBetween(toKSTYMD(couple.createdAt), today) : 0;
    return Array.from({ length: Math.max(MIN_DAYS, back + 1) }, (_, i) => addDaysYMD(today, -i));
  }, [couple, today]);

  const capture = async (meal: MealType) => {
    const photo = await camera.open();
    if (photo) upload(meal, photo.uri);
  };

  const order = (l: FoodLog) => (l.mealType === 'extra' ? MEAL_TYPES.length : MEAL_TYPES.indexOf(l.mealType));
  const photos: ViewerPhoto[] = logs.filter(l => l.photoUrl).sort((a, b) => order(a) - order(b) || a.loggedAt.getTime() - b.loggedAt.getTime())
    .map(l => ({ id: l.id, source: l.photoUrl!, thumb: l.thumb, by: l.userId, at: l.loggedAt }));

  /** 지난 날은 보기만 된다 */
  const actions = (photo: ViewerPhoto): ViewerAction[] => {
    const log = logs.find(l => l.id === photo.id);
    if (!log || !isToday) return [];
    if (log.userId !== me.uid) {
      return [{
        key: 'heart', icon: Heart, label: '하트', on: log.hearted,
        onPress: () => {
          const on = unsaved?.id === log.id ? unsaved.on : !log.hearted;
          haptic.light(); setUnsaved(null);
          attempt(() => setFoodHeart(log.id, on)).catch(error => { console.error('[daily-food] 하트', error); haptic.warning(); setUnsaved({ id: log.id, on }); });
        },
      }];
    }
    const meal = log.mealType;
    // 앞에 찍은 것을 올리는 동안에는 새로 찍어도 올라가지 않는다.
    if (meal === 'extra' || uploads.some(u => u.meal === meal && !u.failed)) return [];
    return [{ key: 'again', icon: Camera, label: '다시 찍기', onPress: () => { setViewing(null); setTimeout(() => { void capture(meal); }, MODAL_GAP_MS); } }];
  };

  return (
    <SafeArea testID="screen-daily-food" style={styles.screen} edges={['top']}>
      <ScreenHeader title="오늘의 밥" onBack={() => router.back()} />
      <View>
        <FlatList
          testID="food-days" horizontal data={dates} keyExtractor={d => d} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dates}
          renderItem={({ item }) => <Chip testID={`day-${item}`} label={dayLabel(item, today)} selected={item === day} onPress={() => setPicked(item === today ? null : item)} />}
        />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {live.failed ? <LoadFailed onRetry={live.retry} /> : live.data === undefined ? (
          MEAL_TYPES.map(m => <View key={m} style={styles.row}><View style={styles.label} /><Skeleton style={styles.skeleton} /><Skeleton style={styles.skeleton} /></View>)
        ) : !isToday && logs.length + uploads.length === 0 ? <Text style={styles.none}>이 날은 기록이 없어요</Text> : (
          <>
            <View style={styles.row}>
              <View style={styles.label} />
              {[partner, me].map(p => <View key={p.uid} style={styles.person}><Avatar person={p} size="sm" /><Text tight style={styles.name} numberOfLines={1}>{p.name}</Text></View>)}
            </View>
            {MEAL_TYPES.map(meal => {
              const isNow = isToday && meal === nowMeal;
              return (
                <View key={meal} style={styles.row} testID={`meal-${meal}`}>
                  <Text tight style={[styles.label, isNow && styles.labelNow]}>{MEAL_LABEL[meal]}</Text>
                  <PartnerCell log={find(partner.uid, meal)} isToday={isToday} styles={styles} meal={meal} onOpen={setViewing} />
                  <MyCell
                    log={find(me.uid, meal)} pending={uploads.find(u => u.meal === meal)} isNow={isNow} isToday={isToday} styles={styles} colors={colors} meal={meal}
                    onOpen={setViewing} onCapture={() => { void capture(meal); }} onRetry={retry} onDiscard={discard}
                  />
                </View>
              );
            })}
            {(isToday || extras.length + pendingExtras.length > 0) && (
              <View style={styles.extras} testID="extras">
                <Text style={styles.extrasLabel}>더 찍은 것</Text>
                <View style={styles.extraRow}>
                  {extras.map(l => (
                    <Pressable key={l.id} style={styles.extra} onPress={() => setViewing(l.id)} accessibilityRole="imagebutton" accessibilityLabel={`${l.userId === me.uid ? me.name : partner.name}의 사진`} testID={`extra-${l.id}`}>
                      <Photo log={l} styles={styles} />
                      <View style={styles.badge}><Avatar person={l.userId === me.uid ? me : partner} size="sm" ring /></View>
                    </Pressable>
                  ))}
                  {pendingExtras.map(u => <View key={u.id} style={styles.extra}><Pending upload={u} styles={styles} onRetry={() => retry(u)} onDiscard={() => discard(u.id)} /></View>)}
                  {isToday && (
                    <Pressable style={[styles.extra, styles.empty]} onPress={() => { void capture('extra'); }} accessibilityRole="button" accessibilityLabel="더 찍기" testID="btn-food-extra">
                      <Plus size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} />
                    </Pressable>
                  )}
                </View>
              </View>
            )}
          </>
        )}
        {unsaved && <SaveFailed />}
      </ScrollView>

      <PhotoViewer photos={photos} startId={viewing} onClose={() => setViewing(null)} actions={actions} {...(isToday ? { onDelete: (p: ViewerPhoto) => deleteFood(p.id) } : {})} />
      {camera.element}
    </SafeArea>
  );
}

const dayLabel = (day: string, today: string) => {
  const ago = daysBetween(day, today);
  return ago === 0 ? '오늘' : ago === 1 ? '어제' : `${weekdayOf(day)} ${Number(day.slice(8))}`;
};

/** 사진 칸. 작은 사진이 없는 옛 기록은 큰 사진으로 그리고, 사진 없이 적은 옛 기록은 이름만 보여 준다. */
function Photo({ log, styles }: { log: FoodLog; styles: Styles }) {
  return (
    <>
      {log.thumb ? <Picture source={{ uri: log.thumb }} style={styles.photo} />
        : log.photoUrl ? <PhotoImage source={log.photoUrl} style={styles.photo} />
        : <View style={styles.written}><Text style={styles.writtenText} numberOfLines={3}>{log.name}</Text></View>}
      {log.hearted && <View style={styles.heart}><Heart size={size.icon.sm} color={white} fill={white} strokeWidth={0} /></View>}
    </>
  );
}

const open = (log: FoodLog, onOpen: (id: string) => void) => (log.photoUrl ? () => onOpen(log.id) : undefined);
/** 화면 읽기가 읽을 말. 칸 전체가 한 덩어리로 읽히므로 하트와 적은 이름까지 여기에 담는다. */
const spoken = (log: FoodLog, meal: string, heart: string) => [log.photoUrl ? `${meal} 사진` : `${meal}, ${log.name}`, log.hearted && heart].filter(Boolean).join(', ');

function PartnerCell({ log, isToday, styles, meal, onOpen }: { log: FoodLog | undefined; isToday: boolean; styles: Styles; meal: Meal; onOpen: (id: string) => void }) {
  if (!log) return <View style={[styles.cell, styles.empty]} testID={`slot-partner-${meal}`}>{isToday && <Text tight style={styles.hint}>아직</Text>}</View>;
  return (
    <Pressable style={styles.cell} onPress={open(log, onOpen)} disabled={!log.photoUrl} accessibilityRole="imagebutton" accessibilityLabel={spoken(log, MEAL_LABEL[meal], '하트를 남겼어요')} testID={`slot-partner-${meal}`}>
      <Photo log={log} styles={styles} />
    </Pressable>
  );
}

function MyCell({ log, pending, isNow, isToday, styles, colors, meal, onOpen, onCapture, onRetry, onDiscard }: {
  log: FoodLog | undefined; pending: MealUpload | undefined; isNow: boolean; isToday: boolean; styles: Styles; colors: Colors; meal: Meal;
  onOpen: (id: string) => void; onCapture: () => void; onRetry: (u: MealUpload) => void; onDiscard: (id: string) => void;
}) {
  if (pending) return <View style={styles.cell} testID={`slot-mine-${meal}`}><Pending upload={pending} styles={styles} onRetry={() => onRetry(pending)} onDiscard={() => onDiscard(pending.id)} /></View>;
  if (log) {
    return (
      <Pressable style={styles.cell} onPress={open(log, onOpen)} disabled={!log.photoUrl} accessibilityRole="imagebutton" accessibilityLabel={spoken(log, `내 ${MEAL_LABEL[meal]}`, '하트를 받았어요')} testID={`slot-mine-${meal}`}>
        <Photo log={log} styles={styles} />
      </Pressable>
    );
  }
  if (!isToday) return <View style={[styles.cell, styles.empty]} testID={`slot-mine-${meal}`} />;
  return (
    <Pressable style={[styles.cell, styles.empty, isNow && styles.now]} onPress={onCapture} accessibilityRole="button" accessibilityLabel={`${MEAL_LABEL[meal]} 찍기`} testID={`slot-mine-${meal}`}>
      {isNow
        ? <><Camera size={size.icon.md} color={colors.accent.ink} strokeWidth={1.8} /><Text tight style={styles.nowText}>찍기</Text></>
        : <Plus size={size.icon.md} color={colors.text.muted} strokeWidth={1.8} />}
    </Pressable>
  );
}

/** 올리는 중이거나 올리지 못한 사진. 찍은 사진을 흐리게 먼저 보여 준다. */
function Pending({ upload, styles, onRetry, onDiscard }: { upload: MealUpload; styles: Styles; onRetry: () => void; onDiscard: () => void }) {
  return (
    <>
      <Picture source={{ uri: upload.uri }} style={styles.photo} blurRadius={upload.failed ? 0 : 8} />
      <View style={styles.cover}>
        {upload.failed ? (
          <>
            <Pressable onPress={onRetry} accessibilityRole="button" style={styles.again} testID={`btn-retry-${upload.meal}`}><Text tight style={styles.againText}>다시 올리기</Text></Pressable>
            <Pressable onPress={onDiscard} accessibilityRole="button" accessibilityLabel="치우기" style={styles.discard} testID={`btn-discard-${upload.meal}`}><X size={size.icon.sm} color={white} strokeWidth={2} /></Pressable>
          </>
        ) : <ActivityIndicator color={white} />}
      </View>
    </>
  );
}

const LABEL_WIDTH = size.touch;
const EXTRA = size.row + space[8];

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen:      { flex: 1, backgroundColor: colors.bg.base },
  dates:       { paddingHorizontal: space[5], paddingVertical: space[2], gap: space[2] },
  body:        { padding: space[5], paddingTop: space[3], gap: space[3] },
  none:        { ...typography.body, color: colors.text.muted, textAlign: 'center', paddingVertical: space[12] },
  row:         { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  label:       { ...typography.caption, color: colors.text.secondary, width: LABEL_WIDTH },
  labelNow:    { color: colors.accent.ink, fontFamily: typography.bodyBold.fontFamily, fontWeight: typography.bodyBold.fontWeight },
  person:      { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  name:        { ...typography.caption, color: colors.text.secondary, flexShrink: 1 },
  skeleton:    { flex: 1, height: undefined, aspectRatio: 4 / 3, borderRadius: radius.lg },
  // borderWidth 0: 점선이 사라진 칸을 Android 가 통째로 잘라 내지 않게 한다(FRONTEND_RULES).
  cell:        { flex: 1, aspectRatio: 4 / 3, borderRadius: radius.lg, borderWidth: 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: space[1] },
  empty:       { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border.strong },
  now:         { borderColor: colors.accent.primary },
  hint:        { ...typography.caption, color: colors.text.muted },
  nowText:     { ...typography.caption, color: colors.accent.ink },
  photo:       { ...StyleSheet.absoluteFill, backgroundColor: colors.bg.subtle },
  written:     { ...StyleSheet.absoluteFill, backgroundColor: colors.bg.subtle, alignItems: 'center', justifyContent: 'center', padding: space[2] },
  writtenText: { ...typography.caption, color: colors.text.primary, textAlign: 'center' },
  heart:       { position: 'absolute', right: space[1], bottom: space[1], padding: space[1], borderRadius: radius.pill, backgroundColor: scrim.soft },
  cover:       { ...StyleSheet.absoluteFill, backgroundColor: scrim.soft, alignItems: 'center', justifyContent: 'center' },
  again:       { minHeight: size.touch, justifyContent: 'center', paddingHorizontal: space[3] },
  againText:   { ...typography.caption, color: white, textDecorationLine: 'underline' },
  discard:     { position: 'absolute', top: 0, right: 0, width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  extras:      { gap: space[2], paddingTop: space[3] },
  extrasLabel: { ...typography.label, color: colors.text.muted },
  extraRow:    { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  extra:       { width: EXTRA, height: EXTRA, borderRadius: radius.lg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  badge:       { position: 'absolute', left: space[1], bottom: space[1] },
});
