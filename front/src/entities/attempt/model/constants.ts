export const TIMER_CHOICES = [0, 15, 30, 45, 90] as const;
export type TimerChoice = (typeof TIMER_CHOICES)[number];
