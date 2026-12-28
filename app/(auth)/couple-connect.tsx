import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { AccountMenu } from '../../components/start/AccountMenu';
import { CodeInput } from '../../components/start/CodeInput';
import { MyCode } from '../../components/start/MyCode';
import { StepBody, StepFrame } from '../../components/start/StepFrame';
import { useSubmit } from '../../components/useSubmit';
import { enterCouple, recheckConnection } from '../../core/auth/session';
import { rememberSetup } from '../../core/auth/setup';
import { createInvite, Invite, joinByCode, myInvite, subscribeCouple } from '../../core/couple';
import { CODE_LENGTH } from '../../core/couple/generateCode';
import { timeLeft } from '../../core/couple/timeLeft';
import { JoinError, JoinErrorReason } from '../../core/couple/types';
import { useAuthStore } from '../../core/stores/auth.store';
import { steadily } from '../../core/utils/firestore';
import { useBackOnline, useOffline } from '../../core/utils/useOffline';
import { useMinute } from '../../core/utils/useToday';
import { Button } from '../../design-system/Button';
import { LoadFailed, SaveFailed } from '../../design-system/LoadFailed';
import { Skeleton } from '../../design-system/Skeleton';
import { size } from '../../design-system/tokens';

const REFUSED: Record<JoinErrorReason, string> = {
  not_found:      '코드를 다시 확인해 주세요',
  expired:        '만료된 코드예요. 새 코드를 부탁해 주세요',
  self:           '내가 만든 코드예요. 상대가 넣어야 해요',
  couple_full:    '이미 다른 사람과 연결된 코드예요',
  already_joined: '방금 다른 사람이 내 코드로 들어왔어요',
};

/** 시작 흐름 3단계: 코드를 만들어 보내거나, 받은 코드를 넣는다. 끊긴 뒤 새로 연결할 때도 쓴다. */
export default function CoupleConnectScreen() {
  const uid = useAuthStore(s => s.user?.uid);
  const ended = useAuthStore(s => s.ended !== null);
  const offline = useOffline();
  const [view, setView] = useState<'choose' | 'mine' | 'enter'>('choose');
  /** 만들어 둔 코드. 아직 모르면 undefined */
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined);
  /** 만들어 둔 코드가 있는지 읽지 못했다. 없다고 하면 새로 만들게 되어, 보내 둔 코드가 죽는다. */
  const [unknown, setUnknown] = useState(false);
  const [code, setCode] = useState('');
  const making = useSubmit('invite', { quiet: true });
  const joining = useSubmit('join');
  useMinute();
  const alive = Boolean(invite && timeLeft(invite.expiresAt));

  const recall = useCallback(async () => {
    if (!uid) return;
    setUnknown(false);
    try {
      const found = await steadily(() => myInvite(uid));
      // 쓸 수 있는 코드가 없으면 상대가 그것으로 이미 들어온 것일 수 있다.
      if (!found && await recheckConnection(uid)) return;
      setInvite(found);
      if (found) setView(was => (was === 'choose' ? 'mine' : was)); // 상대의 코드를 넣는 중이면 그대로 둔다
    } catch (error) {
      console.error('[connect] 내 코드를 읽지 못했어요', error);
      setUnknown(true);
    }
  }, [uid]);
  useEffect(() => { void recall(); }, [recall]);
  useBackOnline(() => { if (!invite) void recall(); });

  // 상대가 내 코드로 들어온 순간을 안다. 받은 코드를 넣는 화면에 있어도 지켜본다.
  const waitingFor = invite?.coupleId;
  useEffect(() => {
    if (!uid || !waitingFor) return;
    return subscribeCouple(waitingFor, couple => { if (couple.status === 'active' && couple.memberIds.length === 2) void enterCouple(uid, waitingFor); });
  }, [uid, waitingFor]);

  const make = () => {
    if (!uid) return;
    setView('mine'); setInvite(null);
    void making.submit(async () => {
      let made: Invite;
      try {
        made = await createInvite(uid);
      } catch (error) {
        // 답만 끊겼으면 서버에는 만들어져 있다. 그 사이 상대가 들어왔으면 이미 이어져 있다.
        if (await recheckConnection(uid).catch(() => false)) return;
        const found = await myInvite(uid).catch(() => null);
        if (!found || !timeLeft(found.expiresAt)) throw error;
        made = found;
      }
      await rememberSetup(uid, made.coupleId, 'since');
      setInvite(made);
      // 새로 연결하기 시작했으니 지난 연결은 되돌릴 수 없다.
      useAuthStore.setState({ ended: null });
    });
  };

  const join = (text: string) => {
    if (!uid) return;
    void joining.submit(async () => {
      try {
        await enterCouple(uid, (await joinByCode(uid, text)).coupleId);
      } catch (error) {
        // 답만 끊겼으면 이미 이어져 있다. 아니면 지난 연결을 놓았는지, 내 코드를 거뒀는지 다시 본다.
        if (await recheckConnection(uid).catch(() => false)) return;
        // 그것도 읽지 못했으면 내 코드가 살아 있는지 모른다. 인터넷이 돌아오면 다시 본다.
        await myInvite(uid).then(setInvite, () => { setInvite(undefined); setUnknown(true); });
        throw error;
      }
    });
  };
  const type = (text: string) => {
    if (text !== code) joining.clear();
    setCode(text);
    if (text.length === CODE_LENGTH && text !== code) join(text);
  };
  const { why } = joining;
  const refused = why instanceof JoinError ? why.reason : null;
  // 틀린 코드는 비우고 다시 받는다. 인터넷 때문에 확인하지 못한 코드는 남겨 둔다.
  useEffect(() => { if (refused) setCode(''); }, [refused, why]);

  const busy = making.busy || joining.busy;
  const back = view !== 'choose' ? () => { setView('choose'); setCode(''); joining.clear(); making.clear(); } : ended ? () => router.back() : undefined;

  return (
    <StepFrame step={3} onBack={busy ? undefined : back} right={<AccountMenu disabled={busy} />} testID="screen-connect">
      {view === 'choose' && (
        <StepBody
          heading="상대와 연결해요" sub={ended ? '새로 연결하기 시작하면 지난 연결은 되돌릴 수 없어요.' : '한 사람이 코드를 만들고, 다른 사람이 그 코드를 넣으면 이어져요.'}
          footer={invite === undefined ? (unknown ? <LoadFailed onRetry={() => { void recall(); }} /> : <><Skeleton height={size.row} /><Skeleton height={size.row} /></>) : (
            <>
              <Button testID="btn-make-code" label={alive ? '내 코드 보기' : '코드 만들기'} size="lg" onPress={alive ? () => setView('mine') : make} disabled={offline && !alive} />
              <Button testID="btn-have-code" label="받은 코드가 있어요" size="lg" variant="secondary" onPress={() => setView('enter')} />
            </>
          )}
        />
      )}
      {view === 'mine' && (
        <StepBody
          heading="이 코드를 상대에게 보내세요"
          footer={making.failed ? <><SaveFailed message="코드를 만들지 못했어요" /><Button testID="btn-make-again" label="다시 만들기" size="lg" onPress={make} disabled={offline} /></>
            : invite && !alive ? <Button testID="btn-make-again" label="새 코드 만들기" size="lg" onPress={make} disabled={offline} /> : undefined}
        >
          {!making.failed && <MyCode invite={invite ?? null} />}
        </StepBody>
      )}
      {view === 'enter' && (
        <StepBody
          heading="받은 코드를 넣어 주세요"
          footer={
            <>
              {why !== null && !refused && <SaveFailed message="연결하지 못했어요. 인터넷을 확인하고 다시 해 주세요" />}
              {(joining.busy || (why !== null && !refused)) && <Button testID="btn-join-again" label="다시 확인하기" size="lg" onPress={() => join(code)} loading={joining.busy} disabled={offline || code.length < CODE_LENGTH} />}
            </>
          }
        >
          <CodeInput testID="input-code" value={code} onChange={type} disabled={joining.busy} />
          {refused && <SaveFailed message={REFUSED[refused]} />}
        </StepBody>
      )}
    </StepFrame>
  );
}
