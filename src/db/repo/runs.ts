import { db } from '..';
import { notify } from '../live';
import { getSetting, setSetting } from './settings';
import { isSport, type RunPoint, type Sport } from '../../domain/run';

/**
 * A finished run or ride as stored. The route is kept compact: [lat, lon, running ms, segment,
 * altitude]. Splits are per kilometre for both; a ride shows them in fives.
 */
export type Run = {
  id: number;
  sport: Sport;
  date: string;
  startedAt: string;
  finishedAt: string;
  activeS: number;
  distanceM: number;
  ascentM: number;
  splits: number[];
  notes: string | null;
};

export type RunWithRoute = Run & { route: RunPoint[] };

type RunRow = Omit<Run, 'splits'> & { splits: string };
type RouteTuple = [number, number, number, number, number | null];

const COLUMNS = `id, sport, date, started_at AS startedAt, finished_at AS finishedAt, active_s AS activeS, distance_m AS distanceM,
  ascent_m AS ascentM, splits, notes`;

const parseSplits = (s: string): number[] => {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
};

const toRun = (r: RunRow): Run => ({ ...r, sport: isSport(r.sport) ? r.sport : 'run', splits: parseSplits(r.splits) });

export function encodeRoute(points: RunPoint[]): string {
  const tuples: RouteTuple[] = points.map((p) => [
    Math.round(p.lat * 1e6) / 1e6,
    Math.round(p.lon * 1e6) / 1e6,
    Math.round(p.a),
    p.seg,
    p.alt == null ? null : Math.round(p.alt * 10) / 10,
  ]);
  return JSON.stringify(tuples);
}

export function decodeRoute(route: string, startedAtMs = 0): RunPoint[] {
  try {
    const tuples = JSON.parse(route) as RouteTuple[];
    return tuples.map(([lat, lon, a, seg, alt]) => ({ lat, lon, a, seg, alt, t: startedAtMs + a }));
  } catch {
    return [];
  }
}

export function saveRun(run: {
  sport: Sport;
  date: string;
  startedAt: string;
  finishedAt: string;
  activeS: number;
  distanceM: number;
  ascentM: number;
  splits: number[];
  route: RunPoint[];
}): number {
  const id = Number(
    db.runSync(
      'INSERT INTO runs (sport, date, started_at, finished_at, active_s, distance_m, ascent_m, route, splits) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      run.sport,
      run.date,
      run.startedAt,
      run.finishedAt,
      Math.round(run.activeS),
      run.distanceM,
      run.ascentM,
      encodeRoute(run.route),
      JSON.stringify(run.splits),
    ).lastInsertRowId,
  );
  notify();
  return id;
}

export function getRun(id: number): RunWithRoute | null {
  const row = db.getFirstSync<RunRow & { route: string }>(`SELECT ${COLUMNS}, route FROM runs WHERE id = ?`, id);
  if (!row) return null;
  const { route, ...rest } = row;
  return { ...toRun(rest), route: decodeRoute(route, Date.parse(row.startedAt)) };
}

export function runsOn(date: string): Run[] {
  return db.getAllSync<RunRow>(`SELECT ${COLUMNS} FROM runs WHERE date = ? ORDER BY started_at`, date).map(toRun);
}

/** Newest first; one sport, or both. */
export function listRuns(sport?: Sport, limit = 500): Run[] {
  const where = sport ? 'WHERE sport = ?' : '';
  return db.getAllSync<RunRow>(`SELECT ${COLUMNS} FROM runs ${where} ORDER BY started_at DESC LIMIT ?`, ...(sport ? [sport, limit] : [limit])).map(toRun);
}

export function runDatesBetween(from: string, to: string): Set<string> {
  return new Set(db.getAllSync<{ date: string }>('SELECT DISTINCT date FROM runs WHERE date BETWEEN ? AND ?', from, to).map((r) => r.date));
}

export function deleteRun(id: number) {
  db.runSync('DELETE FROM runs WHERE id = ?', id);
  notify();
}

/** The fastest a whole kilometre has been run in any run (not ride), in seconds (null before the first). */
export function bestKmSeconds(): number | null {
  let best: number | null = null;
  for (const r of db.getAllSync<{ splits: string }>("SELECT splits FROM runs WHERE sport = 'run'")) {
    for (const s of parseSplits(r.splits)) if (s > 0 && (best === null || s < best)) best = s;
  }
  return best;
}

// --- the run in progress ------------------------------------------------------------------

/** The clock of a run in progress (its fixes are in run_live_points). */
export type LiveRunState = {
  /** Missing in a run started before rides existed: a run. */
  sport?: Sport;
  status: 'running' | 'paused';
  /** Wall clock when the run was started, ms. */
  startedAt: number;
  /** Running time banked before the current stretch, ms. */
  bankedMs: number;
  /** When the current running stretch began (null while paused), ms. */
  resumedAt: number | null;
  seg: number;
  /** Kilometres already announced (for a ride, the last five it was read out at). */
  announcedKm: number;
};

const LIVE_KEY = 'run_live';

export function loadLiveRun(): { state: LiveRunState; points: RunPoint[] } | null {
  const raw = getSetting(LIVE_KEY);
  if (!raw) return null;
  try {
    const state = JSON.parse(raw) as LiveRunState;
    const points = db.getAllSync<RunPoint>('SELECT lat, lon, t, a, seg, alt, acc FROM run_live_points ORDER BY id');
    return { state, points };
  } catch {
    return null;
  }
}

export function saveLiveState(state: LiveRunState | null) {
  if (state) setSetting(LIVE_KEY, JSON.stringify(state));
  else {
    db.runSync('DELETE FROM settings WHERE key = ?', LIVE_KEY);
    db.runSync('DELETE FROM run_live_points');
    notify();
  }
}

export function appendLivePoints(points: RunPoint[]) {
  if (points.length === 0) return;
  db.withTransactionSync(() => {
    for (const p of points) {
      db.runSync('INSERT INTO run_live_points (lat, lon, t, a, seg, alt, acc) VALUES (?, ?, ?, ?, ?, ?, ?)', p.lat, p.lon, p.t, p.a, p.seg, p.alt ?? null, p.acc ?? null);
    }
  });
}

/** The sport last started, which the Cardio tab's card offers first. */
export function lastSport(): Sport {
  const s = getSetting('last_sport');
  return isSport(s) ? s : 'run';
}

export const setLastSport = (sport: Sport) => setSetting('last_sport', sport);

/** Body weight from setup, for a calorie estimate. */
export function bodyWeightKg(): number | null {
  const n = Number(getSetting('body_weight_kg'));
  return Number.isFinite(n) && n > 0 ? n : null;
}
