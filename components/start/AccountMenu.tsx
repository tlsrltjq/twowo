import { router } from 'expo-router';
import { Ellipsis, LogOut, Trash2 } from 'lucide-react-native';
import { useState } from 'react';

import { useAuthStore } from '../../core/stores/auth.store';
import { IconButton } from '../../design-system/IconButton';
import { Sheet } from '../../design-system/Sheet';
import { SheetAction } from '../../design-system/SheetAction';
import { useSignOut } from '../useSignOut';

/** 연결하기 전에도 계정을 바꾸거나 지울 수 있게 하는 메뉴. 어느 계정인지 함께 보여 준다. */
export function AccountMenu({ disabled = false }: { disabled?: boolean }) {
  const email = useAuthStore(s => s.user?.email);
  const [open, setOpen] = useState(false);
  const signOut = useSignOut();
  const choose = (then: () => void) => { setOpen(false); then(); };
  return (
    <>
      <IconButton icon={Ellipsis} label="계정 메뉴" onPress={() => setOpen(true)} disabled={disabled} testID="btn-account-menu" />
      <Sheet visible={open} onClose={() => setOpen(false)} title={email ?? '계정'} testID="sheet-account">
        <SheetAction icon={LogOut} label="로그아웃" onPress={() => choose(signOut)} testID="btn-signout" />
        <SheetAction icon={Trash2} label="계정 삭제" onPress={() => choose(() => router.push('/settings/delete-account'))} testID="btn-delete-account" />
      </Sheet>
    </>
  );
}
