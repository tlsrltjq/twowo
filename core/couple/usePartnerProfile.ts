import { useMembers } from '../members';
import { Couple } from './types';

/** 상대의 이름과 커플 문서. 두 사람 정보는 core/members 가 앱 전체에서 한 번만 구독한다. 새 화면은 useMembers 를 바로 쓴다. */
export function usePartnerProfile(): { partnerUid: string | null; partnerName: string; couple: Couple | null } {
  const { partner, couple } = useMembers();
  return { partnerUid: partner.uid || null, partnerName: partner.name, couple };
}
