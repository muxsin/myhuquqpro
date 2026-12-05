export type ProUserCheck = Readonly<{
  role: 'user' | 'admin';
  proUntil: string | null;
}>;

export function isPro(user: ProUserCheck | null | undefined, nowMs: number = Date.now()): boolean {
  if (!user) {
    return false;
  }
  if (user.role === 'admin') {
    return true;
  }
  if (user.proUntil === null) {
    return false;
  }
  const untilMs = new Date(user.proUntil).getTime();
  return Number.isFinite(untilMs) && untilMs > nowMs;
}
