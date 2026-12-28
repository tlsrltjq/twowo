import type { QueryDocumentSnapshot } from 'firebase/firestore';

export interface Message {
  id: string;
  senderId: string;
  text: string;
  imageUrl?: string;
  /** 대화에 그리는 작은 사진. 2026-12-29 앞에 보낸 사진에는 없다. */
  thumb?: string;
  createdAt: Date | null;
  /** 하트를 남긴 사람 */
  hearts: string[];
  /** 아직 서버가 받지 않은 내 메시지 */
  pending?: boolean;
}

/** 최신순 한 쪽. cursor 는 이 쪽에서 가장 오래된 문서다. */
export interface ChatPage {
  messages: Message[];
  cursor: QueryDocumentSnapshot | null;
  hasMore: boolean;
  /** 아직 서버와 맞춰 보지 못해 이 기기에 남은 것만 있다. 비어 있어도 대화가 없다는 뜻이 아니고, 앞의 말이 더 있을 수 있다. */
  fromCache: boolean;
}
