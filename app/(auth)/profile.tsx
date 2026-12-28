import { ProfileForm } from '../../components/profile/ProfileForm';
import { AccountMenu } from '../../components/start/AccountMenu';
import { StepFrame } from '../../components/start/StepFrame';
import { useAuthStore } from '../../core/stores/auth.store';

/** 시작 흐름 2단계: 이름과 프로필 사진. 사진만 건너뛸 수 있다. */
export default function StartProfileScreen() {
  return (
    <StepFrame step={2} right={<AccountMenu />} testID="screen-start-profile">
      <ProfileForm
        initialName="" initialPhoto={null} heading="어떻게 불러 줄까요?" hint="상대의 화면에 이 이름으로 보여요" submitLabel="다음"
        onSaved={() => useAuthStore.setState({ needsName: false })}
      />
    </StepFrame>
  );
}
