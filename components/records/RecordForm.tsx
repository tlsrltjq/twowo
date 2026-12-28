import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarDays } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { DefaultValues, FieldPath, FieldValues, PathValue, useForm } from 'react-hook-form';
import { Keyboard, Pressable, StyleSheet, TextInputProps, View } from 'react-native';
import type { z } from 'zod';

import type { PhotoEdit } from '../../core/photos/attached';
import { formatDayLong } from '../../core/utils/date';
import { RecordError } from '../../core/utils/putDoc';
import { useTodayKST } from '../../core/utils/useToday';
import { Button } from '../../design-system/Button';
import { haptic } from '../../design-system/haptics';
import type { LucideIcon } from '../../design-system/IconButton';
import { SaveFailed } from '../../design-system/LoadFailed';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { size, space, typography } from '../../design-system/tokens';
import { DatePicker } from '../DatePicker';
import { Line, LineInput } from '../form/Line';
import { PhotoDraft, PhotoSlot } from '../form/PhotoSlot';
import { useTried } from '../form/useTried';
import { useSubmit } from '../useSubmit';

interface TextLine<T extends FieldValues> extends Pick<TextInputProps, 'placeholder' | 'maxLength' | 'multiline' | 'keyboardType'> {
  name: FieldPath<T>;
  icon: LucideIcon;
  label: string;
}

interface RecordFormProps<T extends FieldValues> {
  heading: string;
  schema: z.ZodType<T, T>;
  initial: T;
  /** 맨 위에 크게 쓰는 칸 */
  title: Omit<TextLine<T>, 'icon'>;
  /** 달력에서 고르는 칸. 오늘까지만 고를 수 있다. */
  day?: FieldPath<T>;
  lines: TextLine<T>[];
  /** 비워 둘 수 없는 칸. 하나라도 비면 저장이 흐리다. */
  required: FieldPath<T>[];
  /** 사진을 붙이는 기록에만 준다 */
  photo?: PhotoDraft;
  /** changed 는 처음 값과 달라졌거나 앞에서 저장하려 했던 칸의 이름. 고칠 때는 이것만 적는다. */
  onSave: (values: T, photo: PhotoEdit, changed: string[]) => Promise<unknown>;
  onSaved: () => void;
  onForm: (state: { dirty: boolean; busy: boolean }) => void;
}

const WHY: Record<RecordError['reason'], string> = { gone: '그 사이 지워진 기록이라 고칠 수 없어요', taken: '상대가 먼저 남겼어요' };

/** 쌓는 기록의 폼. 시트 안에서 새로 적을 때와 고칠 때 함께 쓴다. 저장하지 못하면 적은 것을 그대로 둔다. */
export function RecordForm<T extends FieldValues>({ heading, schema, title, day, lines, required, onSave, onSaved, onForm, ...given }: RecordFormProps<T>) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const today = useTodayKST();
  // 고치는 사이 상대가 같은 기록을 바꿔도 쓰던 것과 처음 값은 그대로다.
  const [{ initial, before }] = useState({ initial: given.initial, before: given.photo ?? null });
  const { control, handleSubmit, watch, setValue } = useForm<T>({ resolver: zodResolver(schema), defaultValues: initial as DefaultValues<T> });
  const [photo, setPhoto] = useState(before);
  const [picking, setPicking] = useState(false);
  const { submit, busy, failed, why } = useSubmit('record');
  const tried = useTried();
  const values = watch();
  const changed = Object.keys(initial).filter(key => values[key] !== initial[key]);
  const dirty = photo !== before || changed.length > 0;
  useEffect(() => { onForm({ dirty, busy }); }, [dirty, busy, onForm]);

  const ready = required.every(name => String(values[name] ?? '').trim() !== '');
  const save = handleSubmit(checked => { Keyboard.dismiss(); const keys = tried(changed); void submit(() => onSave(checked, photo?.edit ?? null, keys), onSaved); });
  const picked = day ? String(values[day]) : '';

  return (
    <View style={styles.form}>
      <Text style={styles.heading} accessibilityRole="header">{heading}</Text>
      <LineInput control={control} {...title} name={title.name} big disabled={busy} autoFocus={initial[title.name] === ''} testID={`input-${title.name}`} />
      {day && (
        <>
          <Line icon={CalendarDays}>
            <Pressable testID={`input-${day}`} disabled={busy} onPress={() => { Keyboard.dismiss(); setPicking(on => !on); }} accessibilityRole="button" accessibilityLabel={`날짜 ${formatDayLong(picked, today)}`} style={styles.day}>
              <Text style={styles.text}>{formatDayLong(picked, today)}</Text>
            </Pressable>
          </Line>
          {picking && (
            <DatePicker
              testID="picker-day" value={picked} max={today} onClose={() => setPicking(false)}
              onChange={ymd => { haptic.select(); setValue(day, ymd as PathValue<T, FieldPath<T>>); setPicking(false); }}
            />
          )}
        </>
      )}
      {photo && <PhotoSlot value={photo} onChange={setPhoto} disabled={busy} />}
      {lines.map(({ name, icon, ...line }) => (
        <Line key={name} icon={icon}>
          <LineInput control={control} name={name} {...line} disabled={busy} testID={`input-${name}`} {...(line.keyboardType === 'url' ? { autoCapitalize: 'none' as const, autoCorrect: false } : {})} />
        </Line>
      ))}
      <View style={styles.bottom}>
        {failed && <SaveFailed {...(why instanceof RecordError ? { message: WHY[why.reason] } : {})} />}
        <Button label="저장" onPress={() => { void save(); }} loading={busy} disabled={!ready} testID="btn-save" />
      </View>
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  form:    { gap: 0 },
  heading: { ...typography.caption, color: colors.text.secondary },
  day:     { flex: 1, minHeight: size.row, justifyContent: 'center' },
  text:    { ...typography.body, color: colors.text.primary },
  bottom:  { gap: space[3], paddingTop: space[5] },
});
