import type { QueryDocumentSnapshot } from 'firebase/firestore';

export interface Message {
  id: string;
  senderId: string;
  text: string;
  imageUrl?: string;
  createdAt: Date | null;
  /** 아직 서버가 받지 않은 내 메시지 */
  pending?: boolean;
}

/** 최신순 한 쪽. cursor 는 이 쪽에서 가장 오래된 문서다. */
export interface ChatPage {
  messages: Message[];
  cursor: QueryDocumentSnapshot | null;
  hasMore: boolean;
  /** 서버와 맞춰 보지 못한 결과. 비어 있어도 대화가 없다는 뜻이 아니다. */
  fromCache: boolean;
}

export interface PendingImage {
  coupleId: string;
  tempId: string;
  senderId: string;
  localUri: string;
  status: 'uploading' | 'failed';
}

export interface FailedText {
  coupleId: string;
  tempId: string;
  senderId: string;
  text: string;
}
