const MINUTE = 60_000;

/** 초대 코드의 남은 시간. 1시간이 안 남으면 soon. 지났으면 null */
export function timeLeft(expiresAt: Date, now: number = Date.now()): { text: string; soon: boolean } | null {
  const minutes = Math.ceil((expiresAt.getTime() - now) / MINUTE);
  if (minutes <= 0) return null;
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  const text = [hours > 0 && `${hours}시간`, rest > 0 && `${rest}분`].filter(Boolean).join(' ');
  return { text: `${text} 남았어요`, soon: minutes < 60 };
}
