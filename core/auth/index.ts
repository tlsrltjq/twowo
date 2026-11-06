import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getIdToken,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  User,
} from 'firebase/auth';

import { auth } from '../config/firebase';
import { prepareAccountDeletion } from './accountDeletion';

export { isAccountDeletionPending } from './accountDeletion';

export class AccountDeletionPendingError extends Error {
  constructor() {
    super('연결 해제와 프로필 정리는 끝났습니다. 계정 삭제를 다시 시도해주세요');
    this.name = 'AccountDeletionPendingError';
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function signUpWithEmail(email: string, password: string, displayName: string): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName });
  return cred.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(auth);
}

export function subscribeAuthState(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

// 비밀번호 검증 전에는 어떤 데이터도 변경하지 않는다.
export async function deleteAccount(password: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('로그인이 필요합니다');
  const credential = EmailAuthProvider.credential(user.email, password);
  await reauthenticateWithCredential(user, credential);
  await getIdToken(user, true); // Rules에서도 최근 재인증을 확인하도록 갱신
  await prepareAccountDeletion(user.uid);
  try {
    await deleteUser(user);
  } catch {
    // 프로필 표식이 남아 기존 토큰의 데이터 접근은 계속 차단된다.
    throw new AccountDeletionPendingError();
  }
}
