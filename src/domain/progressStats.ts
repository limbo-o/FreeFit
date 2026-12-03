/**
 * Turning logged sets into the numbers a progress chart shows. Pure, unit-tested.
 *
 * "Best set" is the heaviest ticked set of a session; ties go to the one with more reps, so a
 * session where you added a rep at the same weight still counts as a step up. Bodyweight work
 * (0 kg) has nothing to plot on a weight axis, so those sessions are measured in reps instead.
 */

export type LoggedSet = { weight: number; reps: number; done: boolean };
export type Session = { date: string; sets: LoggedSet[] };

export type SessionPoint = {
  date: string;
  /** Heaviest ticked set. */
  weight: number;
  reps: number;
  /** Sum of weight × reps over the ticked sets (reps only when everything was bodyweight). */
  volume: number;
  /** Epley estimate from the best set: the fairest single number to trend. */
  oneRepMax: number;
};

const round = (n: number) => Math.round(n * 100) / 100;

/** Epley: a 1-rep max implied by lifting `weight` for `reps`. */
export function estimateOneRepMax(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  return round(weight * (1 + reps / 30));
}

export function sessionPoint(session: Session): SessionPoint | null {
  const done = session.sets.filter((s) => s.done && s.reps > 0);
  if (done.length === 0) return null;
  const best = done.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a));
  const weighted = done.some((s) => s.weight > 0);
  return {
    date: session.date,
    weight: best.weight,
    reps: best.reps,
    volume: round(done.reduce((sum, s) => sum + (weighted ? s.weight * s.reps : s.reps), 0)),
    oneRepMax: estimateOneRepMax(best.weight, best.reps),
  };
}

/** Oldest first, sessions with nothing ticked dropped. */
export function seriesFor(sessions: Session[]): SessionPoint[] {
  return sessions
    .map(sessionPoint)
    .filter((p): p is SessionPoint => p !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type Trend = { first: number; last: number; change: number; percent: number };

/** Change between the first and last point of a series (0 when there's nothing to compare). */
export function trend(values: number[]): Trend {
  if (values.length === 0) return { first: 0, last: 0, change: 0, percent: 0 };
  const first = values[0];
  const last = values[values.length - 1];
  const change = round(last - first);
  return { first, last, change, percent: first > 0 ? Math.round((change / first) * 100) : 0 };
}

const DAY_MS = 86_400_000;
const STEPS = [1, 2, 3, 7, 14, 28, 56, 91, 182, 365];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Day marks for a chart's x axis, as `Date.parse('YYYY-MM-DD')` values (UTC midnight). The step
 * grows with the span so at most `maxTicks` fit, and the label says as much as there is room
 * for: the weekday when the marks are days apart ("Fri 16"), the month when weeks apart ("16 Oct").
 */
export function dayTicks(minX: number, maxX: number, maxTicks = 5): { x: number; label: string }[] {
  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return [];
  const first = Math.floor(minX / DAY_MS);
  const last = Math.floor(maxX / DAY_MS);
  const span = last - first;
  const step = STEPS.find((s) => Math.floor(span / s) + 1 <= maxTicks) ?? STEPS[STEPS.length - 1];
  const label = (day: number) => {
    const d = new Date(day * DAY_MS);
    return step < 7 ? `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}` : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  };
  const ticks: { x: number; label: string }[] = [];
  for (let day = first; day <= last; day += step) ticks.push({ x: day * DAY_MS, label: label(day) });
  return ticks;
}
