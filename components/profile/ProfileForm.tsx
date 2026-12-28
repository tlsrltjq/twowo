import { Camera } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { NAME_MAX, saveProfile } from '../../core/couple/profile';
import { choosePhoto } from '../../core/photos/pick';
import { useAuthStore } from '../../core/stores/auth.store';
import { Avatar } from '../../design-system/Avatar';
import { Button } from '../../design-system/Button';
import { FormScroll } from '../../design-system/FormScroll';
import { SaveFailed } from '../../design-system/LoadFailed';
import { Text } from '../../design-system/Text';
import { useColors } from '../../design-system/ThemeContext';
import { Colors } from '../../design-system/themes';
import { radius, size, space, textScale, typography } from '../../design-system/tokens';
import { useSubmit } from '../useSubmit';

interface ProfileFormProps {
  initialName: string;
  initialPhoto: string | null;
  /** 이름이 어디에 쓰이는지 알리는 한 줄 */
  hint: string;
  heading?: string;
  submitLabel: string;
  onSaved: () => void;
}

/** 이름(20자)과 프로필 사진. 가입 두 번째 단계와 설정이 함께 쓴다. */
export function ProfileForm({ initialName, initialPhoto, hint, heading, submitLabel, onSaved }: ProfileFormProps) {
  const colors = useColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const uid = useAuthStore(s => s.user?.uid);
  const [name, setName] = useState(initialName);
  /** undefined 는 사진을 건드리지 않은 상태 */
  const [photoUri, setPhotoUri] = useState<string | null | undefined>(undefined);
  const { busy: saving, failed, submit } = useSubmit('profile');
  const photo = photoUri === undefined ? initialPhoto : photoUri;
  const ready = name.trim().length > 0;

  const changePhoto = async () => {
    const picked = await choosePhoto({ square: true, removable: photo !== null });
    if (picked === 'remove') setPhotoUri(null);
    else if (picked) setPhotoUri(picked.uri);
  };

  const save = () => { if (uid && ready) void submit(() => saveProfile(uid, { name, ...(photoUri === undefined ? {} : { photoUri }) }), onSaved); };

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FormScroll contentStyle={styles.body} showRest>
        {heading !== undefined && <Text style={styles.heading} accessibilityRole="header">{heading}</Text>}
        <Pressable testID="btn-profile-photo" onPress={changePhoto} disabled={saving} accessibilityRole="button" accessibilityLabel="프로필 사진 바꾸기" style={styles.photo}>
          <Avatar person={{ name: name || '?', photo }} size="xl" />
          <View style={styles.badge}><Camera size={size.icon.sm} color={colors.text.inverse} strokeWidth={1.8} /></View>
        </Pressable>
        <View style={styles.field}>
          <TextInput
            maxFontSizeMultiplier={textScale.body} testID="input-profile-name"
            value={name}
            onChangeText={setName}
            maxLength={NAME_MAX}
            editable={!saving}
            placeholder="이름"
            placeholderTextColor={colors.text.muted}
            accessibilityLabel="이름"
            returnKeyType="done"
            onSubmitEditing={save}
            style={styles.input}
          />
          <Text style={styles.hint}>{hint}</Text>
        </View>
      </FormScroll>
      <View style={styles.footer}>
        {failed && <SaveFailed />}
        <Button testID="btn-profile-save" label={submitLabel} size="lg" onPress={save} loading={saving} disabled={!ready} />
      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  fill:    { flex: 1 },
  body:    { padding: space[5], gap: space[6], alignItems: 'center' },
  heading: { ...typography.title2, color: colors.text.primary, alignSelf: 'stretch' },
  photo:   { marginTop: space[4] },
  badge:   { position: 'absolute', right: 0, bottom: 0, width: size.avatar.sm, height: size.avatar.sm, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text.primary, borderWidth: 2, borderColor: colors.bg.base },
  field:   { alignSelf: 'stretch', gap: space[2] },
  input:   { ...typography.title3, lineHeight: undefined, color: colors.text.primary, textAlign: 'center', minHeight: size.row, borderBottomWidth: 1, borderBottomColor: colors.border.strong },
  hint:    { ...typography.caption, color: colors.text.muted, textAlign: 'center' },
  footer:  { padding: space[5], paddingTop: space[2], gap: space[2] },
});
