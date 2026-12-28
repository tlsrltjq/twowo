import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LinkText } from '../../components/settings/LinkText';
import { AccountMenu } from '../../components/start/AccountMenu';
import { StepBody, StepFrame } from '../../components/start/StepFrame';
import { useLostPartner } from '../../components/start/useLostPartner';
import { useSignOut } from '../../components/useSignOut';
import { useSubmit } from '../../components/useSubmit';
import { authCode } from '../../core/auth/errors';
import { returnToCouple } from '../../core/auth/session';
import { useAuthStore } from '../../core/stores/auth.store';
import { iGa } from '../../core/utils/josa';
import { useOffline } from '../../core/utils/useOffline';
import { Avatar } from '../../design-system/Avatar';
import { Button } from '../../design-system/Button';
import { SaveFailed } from '../../design-system/LoadFailed';
import { space } from '../../design-system/tokens';

/**
 * 연결이 끊긴 뒤 두 사람이 보는 화면. 끊은 사람만 되돌릴 수 있고, 되돌리면 두 사람 모두 저절로 돌아간다.
 * 상대가 계정을 지웠거나 새로 연결했는지는 알 수 없고 알리지도 않는다. 그래서 기록이 남아 있다고 말하지 않는다.
 */
export default function DisconnectedScreen() {
  const uid = useAuthStore(s => s.user?.uid);
  const byMe = useAuthStore(s => s.ended?.by === s.user?.uid);
  const partner = useLostPartner();
  const offline = useOffline();
  const signOut = useSignOut();
  const { submit, busy, why } = useSubmit('restore');
  /** 상대가 이미 새 연결을 시작했거나 계정을 지워 서버가 거절했다 */
  const [gone, setGone] = useState(false);
  const name = partner?.name ?? '상대';
  const refused = gone || authCode(why) === 'permission-denied';

  const restore = () => { void submit(async () => {
    try { await returnToCouple(); } catch (error) { if (authCode(error) === 'permission-denied') setGone(true); throw error; }
  }); };
  const connect = () => router.push('/couple-connect');

  if (!uid || partner === undefined) return <StepFrame testID="screen-disconnected">{null}</StepFrame>;
  return (
    <StepFrame right={byMe ? <AccountMenu disabled={busy} /> : undefined} testID="screen-disconnected">
      <StepBody
        heading={byMe ? '연결을 끊었어요' : partner ? `${iGa(partner.name)} 연결을 끊었어요` : '연결이 끊겼어요'}
        sub={byMe
          ? (refused ? '둘이 남긴 기록은 이제 앱에서 볼 수 없어요.' : `둘이 남긴 기록은 지워지지 않았어요. ${iGa(name)} 새 연결을 시작하기 전까지는 되돌릴 수 있어요.`)
          : `지금은 둘이 남긴 기록을 볼 수 없어요. ${iGa(name)} 되돌리면 저절로 다시 이어져요.`}
        footer={byMe ? (
          <>
            {why !== null && <SaveFailed message={refused ? `이제 되돌릴 수 없어요. ${iGa(name)} 새 연결을 시작했거나 계정을 지웠어요` : '되돌리지 못했어요. 다시 눌러 주세요'} />}
            {!refused && <Button testID="btn-restore" label="되돌리기" size="lg" onPress={restore} loading={busy} disabled={offline} />}
            <Button testID="btn-new-couple" label="새로 연결하기" size="lg" variant={refused ? 'primary' : 'secondary'} onPress={connect} disabled={busy} />
          </>
        ) : (
          <>
            <Button testID="btn-new-couple" label="새로 연결하기" size="lg" variant="secondary" onPress={connect} />
            <Button testID="btn-signout" label="로그아웃" size="lg" variant="ghost" onPress={signOut} />
            <View style={styles.small}><LinkText testID="btn-delete-account" label="계정 삭제" onPress={() => router.push('/settings/delete-account')} /></View>
          </>
        )}
      >
        {partner && <View style={styles.photo}><Avatar person={partner} size="xl" /></View>}
      </StepBody>
    </StepFrame>
  );
}

const styles = StyleSheet.create({ photo: { alignItems: 'center', paddingTop: space[4] }, small: { alignItems: 'center' } });
