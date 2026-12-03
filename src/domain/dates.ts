/** Dates are stored as local-time 'YYYY-MM-DD' keys so a workout belongs to the calendar day it was done on. */

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function addDays(key: string, n: number): string {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
}

export function formatDayTitle(key: string): string {
  return fromDateKey(key).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatShortDate(key: string): string {
  return fromDateKey(key).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** "today", "yesterday", "3 days ago", "last year" style relative label. */
export function relativeLabel(key: string): string {
  const today = fromDateKey(todayKey());
  const then = fromDateKey(key);
  const days = Math.round((today.getTime() - then.getTime()) / 86_400_000);
  if (days === 0) return 'today';
  if (days === -1) return 'tomorrow';
  if (days < 0) return `in ${-days} days`;
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  if (days < 365) return `${Math.round(days / 30)} months ago`;
  return days < 730 ? 'last year' : `${Math.round(days / 365)} years ago`;
}

/** 125 → "2:05"; used for stretch durations and the rest timer. */
/** Accepts "12" (seconds) or "1:30" / "1.30" (minutes and seconds); null when it isn't a time yet. */
export function parseDuration(text: string): number | null {
  const trimmed = text.trim().replace(',', ':').replace('.', ':');
  if (trimmed === '') return null;
  const [m, sec] = trimmed.split(':');
  if (sec === undefined) return Number.isFinite(Number(m)) ? Math.round(Number(m)) : null;
  const minutes = Number(m === '' ? 0 : m);
  const seconds = Number(sec === '' ? 0 : sec);
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) return null;
  return Math.round(minutes * 60 + seconds);
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

export function monthKey(key: string): { year: number; month: number } {
  const [y, m] = key.split('-').map(Number);
  return { year: y, month: m };
}

export function formatMonthTitle(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

/** Calendar cells for a month, Monday-first, padded with nulls so every row has 7 entries. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const leading = (first.getDay() + 6) % 7; // Sunday=0 → 6
  const cells: (string | null)[] = Array(leading).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${year}-${pad(month)}-${pad(d)}`);
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}
