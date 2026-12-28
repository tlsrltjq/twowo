import { useEffect, useState } from 'react';

import { recallMembers } from '../../core/members/cache';
import { useAuthStore } from '../../core/stores/auth.store';
import type { AvatarPerson } from '../../design-system/Avatar';

/** 끊긴 상대. 끊긴 뒤에는 서버에서 읽을 수 없어 이 휴대폰이 마지막으로 본 이름과 사진을 쓴다. 모르면 null, 찾는 중이면 undefined */
export function useLostPartner(): AvatarPerson | null | undefined {
  const uid = useAuthStore(s => s.user?.uid);
  const coupleId = useAuthStore(s => s.ended?.coupleId);
  const [partner, setPartner] = useState<AvatarPerson | null | undefined>(undefined);
  useEffect(() => {
    if (!uid || !coupleId) return;
    let alive = true;
    void recallMembers(uid, coupleId).then(saved => {
      const id = saved?.couple.memberIds.find(member => member !== uid);
      const user = id === undefined ? undefined : saved?.users[id];
      if (alive) setPartner(user?.name ? { name: user.name, photo: user.photo, tone: saved?.couple.memberIds[0] === uid ? 1 : 0 } : null);
    });
    return () => { alive = false; };
  }, [uid, coupleId]);
  return partner;
}
