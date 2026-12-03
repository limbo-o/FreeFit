/**
 * Week maths for friends' numbers. Self-contained (no imports) so node's test runner can load it.
 * Days are "YYYY-MM-DD" keys in the phone's own time zone.
 */

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
};
const shift = (key: string, days: number) => {
  const d = dateOf(key);
  d.setDate(d.getDate() + days);
  return keyOf(d);
};

/** The Monday starting the week `day` is in. */
export const weekStart = (day: string) => shift(day, -((dateOf(day).getDay() + 6) % 7));

export type WeekNumbers = { start: string; strength: number; stretch: number; cardio: number; runKm: number; rideKm?: number; volumeKg: number };

/**
 * A friend's snapshot as it stands today. Phones upload whenever the app is opened or put away,
 * so a snapshot from an earlier week means nothing done yet this week, and one last uploaded
 * before yesterday means the streak has lapsed.
 */
export function asOfToday<T extends { week?: WeekNumbers; streak?: number }>(stats: T, statsAt: number | null | undefined, today: string): T {
  const synced = statsAt ? keyOf(new Date(statsAt)) : '';
  const start = weekStart(today);
  const week = stats.week?.start === start ? stats.week : { start, strength: 0, stretch: 0, cardio: 0, runKm: 0, rideKm: 0, volumeKg: 0 };
  return { ...stats, week, streak: synced >= shift(today, -1) ? (stats.streak ?? 0) : 0 };
}
