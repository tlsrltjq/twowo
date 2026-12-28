export interface CellPhoto {
  /** 큰 사진의 참조. 작은 사진은 사진 목록(album)에 있다. */
  ref: string;
  by: string;
}

export interface BingoBoard {
  id: string;
  coupleId: string;
  /** 'personal' 은 예전에 만든 개인 판. 지난 판에서만 본다. */
  boardType: 'couple' | 'personal';
  ownerUid: string | null;
  status: 'active' | 'completed';
  /** 25개 고정 (BR-2) */
  items: string[];
  checkedItems: Record<string, true>;
  checkedBy: Record<string, { uid: string; at: Date | null }>;
  photos: Record<string, CellPhoto>;
  startedAt: Date | null;
  completedAt: Date | null;
  /** 이 휴대폰에서 시작하거나 고쳤고 아직 서버에 닿지 않았다 */
  pending: boolean;
}
