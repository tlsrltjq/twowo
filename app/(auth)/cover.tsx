import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CoverForm } from '../../components/profile/CoverForm';
import { CoverImage } from '../../components/profile/CoverImage';
import { WithMembers } from '../../components/profile/WithMembers';
import { StepBody, StepFrame } from '../../components/start/StepFrame';
import { passSetup } from '../../core/auth/session';
import { useMembers } from '../../core/members';
import { iGa } from '../../core/utils/josa';
import { Button } from '../../design-system/Button';
import { Skeleton } from '../../design-system/Skeleton';
import { radius, size } from '../../design-system/tokens';

/** 시작 흐름 5단계: 오늘 탭 맨 위에 걸 사진. 상대가 먼저 걸었으면 확인만 받는다. */
export default function StartCoverScreen() {
  const { me, partner, couple, loading } = useMembers();
  const cover = couple?.coverPhoto ?? null;
  /** 내가 고르고 있다. 이때는 상대가 걸어도 화면을 바꾸지 않는다. */
  const [changing, setChanging] = useState(false);
  const [sending, setSending] = useState(false);
  const pass = () => passSetup('cover');
  const theirs = cover && cover.by !== me.uid && !changing ? cover : null;

  return (
    <StepFrame
      step={5} onBack={changing && !sending && cover ? () => setChanging(false) : undefined} testID="screen-start-cover"
      right={theirs ? undefined : <Button testID="btn-skip" label={cover?.by === me.uid ? '다음' : '건너뛰기'} variant="ghost" size="sm" onPress={pass} />}
    >
      {loading ? <StepBody heading="첫 화면에 걸 사진"><Skeleton height={size.cover} /></StepBody> : theirs ? (
        <StepBody
          heading={`${iGa(partner.name)} 이 사진을 걸었어요`}
          footer={
            <>
              <Button testID="btn-agree" label="맞아요" size="lg" onPress={pass} />
              <Button testID="btn-change" label="고칠게요" size="lg" variant="secondary" onPress={() => setChanging(true)} />
            </>
          }
        >
          <View style={styles.frame} testID="cover-preview"><CoverImage cover={theirs} /></View>
        </StepBody>
      ) : <StepBody heading="첫 화면에 걸 사진"><WithMembers><CoverForm removable={false} onPick={() => setChanging(true)} onBusy={setSending} onSaved={pass} /></WithMembers></StepBody>}
    </StepFrame>
  );
}

const styles = StyleSheet.create({ frame: { height: size.cover, borderRadius: radius.lg, overflow: 'hidden' } });
