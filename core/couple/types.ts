/** 오늘 탭 맨 위의 사진. 원본은 photoData 에 있고 썸네일은 바로 그리려고 여기에 둔다. */
export interface CoverPhoto {
  ref: string;
  thumb: string;
  by: string;
}

export interface Couple {
  id: string;
  memberIds: string[];
  createdAt: Date;
  anniversaryDate?: Date;
  status: 'active' | 'disconnected';
  disconnectedAt?: Date;
  disconnectedBy?: string;
  coverPhoto?: CoverPhoto | null;
  pinnedMessageId?: string | null;
}

export type JoinErrorReason = 'expired' | 'not_found' | 'self' | 'already_joined' | 'couple_full';

export class JoinError extends Error {
  constructor(public readonly reason: JoinErrorReason) {
    super(`join_failed:${reason}`);
    this.name = 'JoinError';
  }
}
