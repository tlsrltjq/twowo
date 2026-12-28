import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SinceForm } from '../../components/profile/SinceForm';
import { WithMembers } from '../../components/profile/WithMembers';
import { StepBody, StepFrame } from '../../components/start/StepFrame';
import { passSetup } from '../../core/auth/session';
import { useMembers } from '../../core/members';
import { daysBetween, formatDay, toKSTYMD } from '../../core/utils/date';
import { iGa, waGwa } from '../../core/utils/josa';
import { useTodayKST } from '../../core/utils/useToday';
import { AvatarPair } from '../../design-system/Avatar';
import { Button } from '../../design-system/Button';
import { SkeletonBlock } from '../../design-system/Skeleton';
import { space } from '../../design-system/tokens';

/** 시작 흐름 4단계: 연결됐음을 알리고 사귄 날을 묻는다. 상대가 먼저 정했으면 확인만 받는다. */
export default function StartSinceScreen() {
  const { me, partner, couple, loading } = useMembers();
  const today = useTodayKST();
  const saved = couple?.anniversaryDate ? toKSTYMD(couple.anniversaryDate) : null;
  /** 내가 고르고 있다. 이때는 상대가 정해도 화면을 바꾸지 않는다. */
  const [picking, setPicking] = useState(false);
  const confirm = saved !== null && !picking;
  const pass = () => passSetup('since');

  return (
    <StepFrame
      step={4} onBack={saved !== null && picking ? () => setPicking(false) : undefined} testID="screen-start-since"
      right={confirm ? undefined : <Button testID="btn-skip" label="건너뛰기" variant="ghost" size="sm" onPress={pass} />}
    >
      <View style={styles.pair}>{loading ? <SkeletonBlock lines={1} /> : <AvatarPair people={[me, partner]} size="lg" />}</View>
      {confirm ? (
        <StepBody
          heading={`${iGa(partner.name)} ${formatDay(saved, today)}로 정했어요`} sub={`오늘이 ${daysBetween(saved, today) + 1}일째예요. 맞나요?`}
          footer={
            <>
              <Button testID="btn-agree" label="맞아요" size="lg" onPress={pass} />
              <Button testID="btn-change" label="고칠게요" size="lg" variant="secondary" onPress={() => setPicking(true)} />
            </>
          }
        />
      ) : (
        <WithMembers padded>
          <SinceForm heading={`${waGwa(partner.name)} 연결됐어요. 언제부터 만났어요?`} submitLabel="다음" onPick={() => setPicking(true)} onSaved={pass} />
        </WithMembers>
      )}
    </StepFrame>
  );
}

const styles = StyleSheet.create({ pair: { alignItems: 'flex-start', paddingHorizontal: space[5], paddingTop: space[4] } });
