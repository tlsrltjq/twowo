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
  updatePassword,
  User,
} from 'firebase/auth';

import { auth } from '../config/firebase';
import { steadily } from '../utils/firestore';
import { prepareAccountDeletion } from './accountDeletion';
import { eraseMine } from './eraseMine';
import { authCode, isWrongPassword } from './errors';

/** 연결과 프로필은 정리됐는데 끝까지 지우지 못했다. 다시 하면 남은 것부터 지운다. */
export class AccountDeletionPendingError extends Error {
  constructor(readonly why: unknown) {
    super('계정을 끝까지 지우지 못했어요');
    this.name = 'AccountDeletionPendingError';
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  return (await signInWithEmailAndPassword(auth, email, password)).user;
}

/** 이름은 다음 걸음에서 받는다. */
export async function signUpWithEmail(email: string, password: string): Promise<User> {
  return (await createUserWithEmailAndPassword(auth, email, password)).user;
}

/** 가입하지 않은 이메일이어도 보낸 것처럼 끝낸다. 누가 가입했는지 알아내지 못하게 한다. */
export async function sendPasswordReset(email: string): Promise<void> {
  auth.languageCode = 'ko'; // 메일의 말
  await sendPasswordResetEmail(auth, email).catch(error => { if (authCode(error) !== 'auth/user-not-found') throw error; });
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(auth);
}

export function subscribeAuthState(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

/** 비밀번호를 다시 받아 본인인지 확인한다. */
async function confirmMe(password: string): Promise<User> {
  const user = auth.currentUser;
  if (!user?.email) throw new Error('로그인이 필요합니다');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  return user;
}

export async function changePassword(current: string, next: string): Promise<void> {
  try {
    await updatePassword(await confirmMe(current), next);
  } catch (error) {
    if (!isWrongPassword(error)) throw error;
    // 앞에서 바꿨는데 답만 끊겼으면 이미 새 비밀번호다. 틀렸다고 하기 전에 그것부터 본다.
    await confirmMe(next).catch(() => { throw error; });
  }
}

/**
 * 계정과 내가 남긴 것을 지운다(BR-A1~A3). 비밀번호를 확인하기 전에는 아무것도 바꾸지 않는다.
 * 순서: 연결 끊기와 프로필 비우기(한 번에) → 내가 적고 올린 것 → 로그인 계정.
 * 첫 단계가 끝난 뒤의 실패는 모두 AccountDeletionPendingError 로 알린다. 다시 부르면 남은 것부터 이어서 지운다.
 */
export async function deleteAccount(password: string): Promise<void> {
  const user = await confirmMe(password);
  await getIdToken(user, true); // 규칙에서도 방금 확인한 사람인지 본다
  await prepareAccountDeletion(user.uid);
  try {
    await steadily(() => eraseMine(user.uid)); // 이미 지운 것은 없으므로 처음부터 다시 불러도 된다
    await deleteUser(await confirmMe(password)); // 지우는 데 오래 걸렸으면 확인한 때가 지나 있다
  } catch (error) {
    throw new AccountDeletionPendingError(error);
  }
}
