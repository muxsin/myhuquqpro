export function computeServerClockOffset(
  serverNow: string,
  clientNowMs: number = Date.now(),
): number {
  const parsedServerNow = new Date(serverNow).getTime();
  return Number.isFinite(parsedServerNow) ? parsedServerNow - clientNowMs : 0;
}

export function computeRemainingSeconds(
  deadlineAt: string,
  offsetMs: number,
  clientNowMs: number = Date.now(),
): number {
  const deadlineMs = new Date(deadlineAt).getTime();
  if (!Number.isFinite(deadlineMs)) {
    return 0;
  }
  const serverNowEstimate = clientNowMs + offsetMs;
  return Math.max(0, Math.ceil((deadlineMs - serverNowEstimate) / 1000));
}
