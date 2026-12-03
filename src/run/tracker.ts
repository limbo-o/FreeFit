import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { appendLivePoints, loadLiveRun, saveLiveState, saveRun, setLastSport, type LiveRunState } from '../db/repo/runs';
import { toDateKey } from '../domain/dates';
import { acceptPoint, formatClock, formatKm, haversine, kmSplits, rateOf, splitAnnouncement, SPORTS, summarise, type RunPoint, type Sport } from '../domain/run';
import { say } from '../timer/speech';
import { holdAudio, playTone, releaseAudio } from '../timer/store';

/**
 * Records a run or a ride (one at a time; "run" in the names below means either): GPS fixes
 * arrive through a background location task, so tracking carries on
 * with the screen locked or another app in front, and every fix is written to the database as it
 * lands, so a run survives the app being closed. Pure arithmetic lives in `domain/run.ts`.
 */
export const RUN_TASK = 'freefit-run-location';
const AUDIO_TAG = 'run';
const NOTE_ID = 'freefit-run';
/** Fewer metres than this isn't a run worth keeping. */
export const MIN_RUN_M = 50;

export type RunSnapshot = {
  sport: Sport;
  status: 'idle' | 'running' | 'paused';
  startedAt: number;
  bankedMs: number;
  resumedAt: number | null;
  points: RunPoint[];
  distanceM: number;
  /** Accuracy of the latest fix, kept or not, so the screen can say how good the GPS is. */
  accuracy: number | null;
};

const IDLE: RunSnapshot = { sport: 'run', status: 'idle', startedAt: 0, bankedMs: 0, resumedAt: null, points: [], distanceM: 0, accuracy: null };

let snapshot: RunSnapshot = IDLE;
let state: LiveRunState | null = null;
let loaded = false;
const listeners = new Set<() => void>();

function emit(next: Partial<RunSnapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((l) => l());
}

/**
 * Read a run in progress back from the database. Lazy because this module is loaded before the
 * database is migrated, and the location task can fire in a relaunch before any screen renders.
 */
function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  const live = loadLiveRun();
  if (!live) return;
  state = live.state;
  let distanceM = 0;
  for (let i = 1; i < live.points.length; i++) if (live.points[i].seg === live.points[i - 1].seg) distanceM += haversine(live.points[i - 1], live.points[i]);
  snapshot = { sport: state.sport ?? 'run', status: state.status, startedAt: state.startedAt, bankedMs: state.bankedMs, resumedAt: state.resumedAt, points: live.points, distanceM, accuracy: null };
  if (state.status === 'running') holdAudio(AUDIO_TAG);
}

/** Running time at a wall-clock moment: what was banked plus the current stretch, if running. */
export function activeMsAt(s: Pick<RunSnapshot, 'bankedMs' | 'resumedAt'>, now = Date.now()): number {
  return s.bankedMs + (s.resumedAt != null ? Math.max(0, now - s.resumedAt) : 0);
}

function persist() {
  if (!state) return;
  state = { ...state, bankedMs: snapshot.bankedMs, resumedAt: snapshot.resumedAt, status: snapshot.status === 'paused' ? 'paused' : 'running' };
  saveLiveState(state);
}

function onLocations(locations: Location.LocationObject[]) {
  ensureLoaded();
  if (!state) return;
  const last = locations[locations.length - 1];
  if (last) emit({ accuracy: last.coords.accuracy ?? null });
  // Paused: the dot on the map still moves, but nothing is recorded.
  if (snapshot.status !== 'running' || snapshot.resumedAt == null) return;
  const kept: RunPoint[] = [];
  let prev = snapshot.points[snapshot.points.length - 1] ?? null;
  let distanceM = snapshot.distanceM;
  for (const loc of locations) {
    // A fix from before this stretch of running began (a queued update) belongs to the pause.
    if (loc.timestamp < snapshot.resumedAt) continue;
    const p: RunPoint = {
      lat: loc.coords.latitude,
      lon: loc.coords.longitude,
      t: loc.timestamp,
      a: activeMsAt(snapshot, loc.timestamp),
      seg: state.seg,
      alt: loc.coords.altitude ?? null,
      acc: loc.coords.accuracy ?? null,
    };
    if (!acceptPoint(prev, p, SPORTS[snapshot.sport].maxSpeedMs)) continue;
    if (prev && prev.seg === p.seg) distanceM += haversine(prev, p);
    kept.push(p);
    prev = p;
  }
  if (kept.length === 0) return;
  appendLivePoints(kept);
  const points = [...snapshot.points, ...kept];
  emit({ points, distanceM });
  announceKilometres(points, distanceM);
}

/**
 * Each split is rung and read out: distance, time so far, and how that split went. A run's split
 * is every kilometre, a ride's every five.
 */
function announceKilometres(points: RunPoint[], distanceM: number) {
  if (!state) return;
  const every = SPORTS[snapshot.sport].splitKm;
  const km = Math.floor(distanceM / 1000 / every) * every;
  if (km === 0 || km <= state.announcedKm) return;
  const split = kmSplits(points)
    .slice(km - every, km)
    .reduce((sum, x) => sum + x, 0);
  state = { ...state, announcedKm: km };
  persist();
  void playTone().then(() => say(splitAnnouncement(km, activeMsAt(snapshot), split, snapshot.sport)));
}

// Defined at load, as background tasks must be: iOS may relaunch the app just to deliver fixes.
if (!TaskManager.isTaskDefined(RUN_TASK)) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(RUN_TASK, async ({ data, error }) => {
    if (error || !data?.locations) return;
    onLocations(data.locations);
  });
}

async function startUpdates(sport: Sport) {
  if (await Location.hasStartedLocationUpdatesAsync(RUN_TASK).catch(() => false)) return;
  await Location.startLocationUpdatesAsync(RUN_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    activityType: Location.ActivityType.Fitness,
    distanceInterval: 3,
    timeInterval: 1000,
    pausesUpdatesAutomatically: false,
    // The blue pill: iOS keeps a run started in the app going in the background with only
    // "while using" permission, and the user can see that it is.
    showsBackgroundLocationIndicator: true,
    foregroundService: { notificationTitle: `FreeFit is recording your ${SPORTS[sport].noun}`, notificationBody: 'Tap to open it', notificationColor: '#0A84FF' },
  });
}

async function stopUpdates() {
  if (await Location.hasStartedLocationUpdatesAsync(RUN_TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(RUN_TASK).catch(() => {});
  }
}

export type StartResult = 'started' | 'denied' | 'error';

export async function startRun(sport: Sport = 'run'): Promise<StartResult> {
  ensureLoaded();
  if (snapshot.status !== 'idle') return 'started';
  const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
  if (!perm?.granted) return 'denied';
  const now = Date.now();
  state = { sport, status: 'running', startedAt: now, bankedMs: 0, resumedAt: now, seg: 0, announcedKm: 0 };
  saveLiveState(null);
  saveLiveState(state);
  setLastSport(sport);
  emit({ sport, status: 'running', startedAt: now, bankedMs: 0, resumedAt: now, points: [], distanceM: 0 });
  // Holds the audio session (and with it the app) awake for the voice cues with the screen locked.
  holdAudio(AUDIO_TAG);
  try {
    await startUpdates(sport);
  } catch {
    discardRun();
    return 'error';
  }
  say(`${SPORTS[sport].label} started`);
  return 'started';
}

export function pauseRun() {
  if (snapshot.status !== 'running') return;
  emit({ status: 'paused', bankedMs: activeMsAt(snapshot), resumedAt: null });
  persist();
  say(`${SPORTS[snapshot.sport].label} paused`);
}

export function resumeRun() {
  if (snapshot.status !== 'paused' || !state) return;
  // A new segment: the gap between where they paused and where they resume isn't run distance.
  state = { ...state, seg: state.seg + 1 };
  emit({ status: 'running', resumedAt: Date.now() });
  persist();
  say(`${SPORTS[snapshot.sport].label} resumed`);
}

function clear() {
  void stopUpdates();
  releaseAudio(AUDIO_TAG);
  void Notifications.dismissNotificationAsync(NOTE_ID).catch(() => {});
  void Notifications.cancelScheduledNotificationAsync(NOTE_ID).catch(() => {});
  state = null;
  saveLiveState(null);
  emit(IDLE);
}

/** Save the run and stop. Returns the new run's id, or null when it was too short to keep. */
export function finishRun(): number | null {
  ensureLoaded();
  if (snapshot.status === 'idle') return null;
  const activeMs = activeMsAt(snapshot);
  const summary = summarise(snapshot.points, activeMs);
  let id: number | null = null;
  if (summary.distanceM >= MIN_RUN_M) {
    const started = new Date(snapshot.startedAt);
    id = saveRun({
      sport: snapshot.sport,
      date: toDateKey(started),
      startedAt: started.toISOString(),
      finishedAt: new Date().toISOString(),
      activeS: Math.round(activeMs / 1000),
      distanceM: summary.distanceM,
      ascentM: summary.ascentM,
      splits: summary.splits,
      route: snapshot.points,
    });
    say(`${SPORTS[snapshot.sport].label} complete. ${formatKm(summary.distanceM)} kilometres.`);
  }
  clear();
  return id;
}

export function discardRun() {
  clear();
}

export function useRun(): RunSnapshot {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => {
      ensureLoaded();
      return snapshot;
    },
  );
}

// --- the lock screen ------------------------------------------------------------------------

/**
 * While the app is away, one notification keeps the run's numbers on the lock screen, rewritten
 * every few seconds in place (silent, passive). Gone the moment the app is back in front.
 */
let lastNote = '';
setInterval(() => {
  if (snapshot.status === 'idle' || AppState.currentState === 'active') return;
  const activeMs = activeMsAt(snapshot);
  const rate = rateOf(snapshot.sport, snapshot.distanceM, activeMs);
  const body = `${formatKm(snapshot.distanceM)} km · ${formatClock(activeMs)} · ${rate.value} ${rate.unit}`;
  const label = SPORTS[snapshot.sport].label;
  const title = snapshot.status === 'paused' ? `${label} paused` : snapshot.sport === 'ride' ? 'Riding' : 'Running';
  if (`${title}|${body}` === lastNote) return;
  lastNote = `${title}|${body}`;
  void Notifications.scheduleNotificationAsync({
    identifier: NOTE_ID,
    content: { title, body, sound: false, sticky: true, autoDismiss: false, interruptionLevel: 'passive' },
    trigger: null,
  }).catch(() => {});
}, 5000);

AppState.addEventListener('change', (s) => {
  if (s !== 'active') return;
  lastNote = '';
  void Notifications.dismissNotificationAsync(NOTE_ID).catch(() => {});
});
