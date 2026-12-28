import { z } from 'zod';

export const PASSWORD_MIN = 6;

const email = z.string().trim().email('이메일 주소를 다시 확인해 주세요');
const newPassword = z.string().min(PASSWORD_MIN, `${PASSWORD_MIN}자 이상으로 적어 주세요`);

export const signUpSchema = z.object({ email, password: newPassword });
/** 로그인에서는 길이를 따지지 않는다. 틀렸는지는 서버가 답한다. */
export const loginSchema = z.object({ email, password: z.string().min(1, '비밀번호를 적어 주세요') });
export const resetSchema = z.object({ email });
export const passwordSchema = z.object({ current: z.string().min(1, '지금 비밀번호를 적어 주세요'), next: newPassword });

export type SignUpInput = z.infer<typeof signUpSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResetInput = z.infer<typeof resetSchema>;
export type PasswordInput = z.infer<typeof passwordSchema>;
