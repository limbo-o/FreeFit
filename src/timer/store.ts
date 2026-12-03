import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Notifications from 'expo-notifications';
import { useSyncExternalStore } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { getTimerTone } from '../db/repo/settings';
import { formatDuration } from '../domain/dates';
import { say, stopSpeaking } from './speech';
import { DEFAULT_TONE, isToneId, SILENCE, TONES, type ToneId } from './tones';

/**
 * One app-wide countdown, driven by absolute timestamps so it survives backgrounding. A timer is
 * a sequence of segments (a rest timer is a one-segment sequence; a HIIT block is work/rest ×
 * rounds). Every segment boundary beeps in the foreground and has a local notification scheduled
 * up front so it also fires with the screen locked; when the app wakes after boundaries have
 * passed it catches up quietly instead of replaying the beeps.
 */
export type SegmentKind = 'work' | 'rest' | 'single';
export type Segment = {
  label: string;
  seconds: number;
  kind?: SegmentKind;
  /** Spoken when this segment starts (hands-free modes). */
  say?: string;
  /** Speak "three, two, one" over this segment's last seconds. */
  countdown?: boolean;
  /**
   * Don't beep when this segment ends. For a spoken lead-in, whose own countdown already marks
   * the hand-over: a bell there would land on top of the "go".
   */
  silentEnd?: boolean;
};

export type TimerSnapshot = {
  running: boolean;
  /** Whole seconds left in the current segment, or 0. */
  remaining: number;
  /** Length of the current segment in seconds. */
  duration: number;
  /** Optional identifier of what started the timer (e.g. a stretch or HIIT item id). */
  tag: string | null;
  /** Current segment's label/kind (null when idle). */
  label: string | null;
  kind: SegmentKind | null;
  segmentIndex: number;
  segmentCount: number;
};

const IDLE: TimerSnapshot = { running: false, remaining: 0, duration: 0, tag: null, label: null, kind: null, segmentIndex: 0, segmentCount: 0 };
let snapshot: TimerSnapshot = IDLE;

let segments: Segment[] = [];
let startedAt = 0;
let currentIndex = 0;
let onSegment: ((index: number) => void) | null = null;
/** Guards the spoken countdown so each number is said once. */
let lastCounted = 0;
let onComplete: (() => void) | null = null;
let interval: ReturnType<typeof setInterval> | null = null;
let notificationIds: string[] = [];
/** Bumped by every start/stop so an in-flight scheduling pass can tell it has been superseded. */
let scheduleGen = 0;
let warnedAboutPermission = false;
const listeners = new Set<() => void>();

/** A boundary that passed more than this long ago was already announced by its notification. */
const LATE_MS = 1500;
const KEEP_AWAKE_TAG = 'freefit-timer';

/** Expo Go can't bundle custom notification sounds, so fall back to the system default there. */
const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/**
 * Play through the iOS "playback" category so the alert sounds with the ringer switch off, and
 * keep the session alive in the background (the app keeps the silent loop below playing while a
 * timer runs, which is what lets the beep fire on time with the screen locked). `mixWithOthers`
 * leaves the user's music alone.
 */
const AUDIO_MODE = { playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'mixWithOthers' } as const;

function applyAudioMode() {
  setAudioModeAsync(AUDIO_MODE).catch(() => {});
}
applyAudioMode();

/**
 * Looping silence played for as long as a timer is running. Two jobs: it holds the audio session
 * active so a tone can sound while the app is backgrounded or the phone is locked, and it keeps
 * the JS timer ticking so the boundary is announced at the right moment rather than on return.
 */
let keepAlive: AudioPlayer | null = null;

function startKeepAlive() {
  try {
    if (!keepAlive) {
      keepAlive = createAudioPlayer(SILENCE);
      keepAlive.loop = true;
    }
    keepAlive.play();
  } catch {
    keepAlive = null;
  }
}

/**
 * The silent loop is the only reason the bell can ring with the phone locked, so it is checked on
 * every tick: a call, another app grabbing the audio session, or a decoder hiccup can stop it, and
 * once it stops iOS suspends us and the countdown freezes. A stopped player is restarted, and one
 * that refuses to restart is thrown away and rebuilt.
 */
function pokeKeepAlive() {
  try {
    if (keepAlive && keepAlive.playing) return;
    applyAudioMode();
    if (keepAlive) {
      keepAlive.play();
      if (keepAlive.playing) return;
      try {
        keepAlive.remove();
      } catch {}
      keepAlive = null;
    }
    startKeepAlive();
  } catch {
    keepAlive = null;
  }
}

function stopKeepAlive() {
  try {
    keepAlive?.pause();
  } catch {}
}

/**
 * Who needs the audio session kept alive. The silent loop plays while anyone holds it and stops
 * when the last lets go: a running countdown ('timer'), the bell and line that end one ('tail'),
 * and a hands-free chain between its steps (stretch auto mode). Stopping it the instant a
 * countdown finished let iOS suspend the app before the final bell had even loaded, so the bell
 * went missing now and then with the app in the background, and in auto mode the whole routine
 * froze in the gap between one stretch and the next until the app was opened again.
 */
const holds = new Set<string>();

export function holdAudio(tag: string) {
  holds.add(tag);
  startKeepAlive();
}

export function releaseAudio(tag: string) {
  if (!holds.delete(tag)) return;
  if (holds.size === 0) stopKeepAlive();
}

/** The bell (and whatever is read after it) that ended the last countdown, until it has finished. */
let announcing: Promise<void> = Promise.resolve();
/** Bumped on every new tail, so an old one finishing late can't cut a newer one short. */
let tailGen = 0;
/** How long the session stays up after the last sound, for a chain to start its next step. */
const TAIL_GRACE_MS = 2500;

Notifications.setNotificationHandler({
  // In the foreground we play the tone ourselves and the screen already shows the countdown, so
  // keep the system notification out of the way entirely.
  handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }),
});

function emit(next: Partial<TimerSnapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((l) => l());
}

export function currentTone(): ToneId {
  const stored = getTimerTone();
  return isToneId(stored) ? stored : DEFAULT_TONE;
}

/** Seconds from the sequence start to the end of segment i. */
const endOf = (i: number) => segments.slice(0, i + 1).reduce((acc, s) => acc + s.seconds, 0);

function tick() {
  const now = Date.now();
  pokeKeepAlive();
  const elapsed = (now - startedAt) / 1000;
  let idx = segments.length;
  let remaining = 0;
  for (let i = 0; i < segments.length; i++) {
    if (elapsed < endOf(i)) {
      idx = i;
      remaining = Math.ceil(endOf(i) - elapsed);
      break;
    }
  }
  // Announce every boundary we've crossed since the last tick (several at once after waking).
  for (let i = currentIndex; i < idx; i++) {
    // A boundary that passed long ago was already announced by its notification: don't replay it.
    const late = now - (startedAt + endOf(i) * 1000) > LATE_MS;
    const line = segments[i + 1]?.say ?? finalSay ?? undefined;
    if (!late) {
      if (segments[i].silentEnd) say(line);
      // Nothing is ever spoken over the bell: the line waits for it to stop ringing.
      else announcing = playTone().then(() => new Promise<void>((done) => say(line, done)));
    }
    // Only ever one "time is up" in the tray: the boundary we just passed replaces the one before.
    if (i > 0) dismissAlert(i - 1);
    // Mid-sequence, and with the app alive to keep the countdown card current, that card already
    // says what this alert says ("Bear Crawl · Rest · 2/12"), so once it has rung it goes too:
    // one card, not two. If iOS suspends the app this never runs and the alerts stay as the
    // fallback they are meant to be. The last boundary's alert is the "done" and always stays.
    if (i < segments.length - 1) {
      const gen = scheduleGen;
      setTimeout(() => {
        if (gen === scheduleGen) dismissAlert(i);
      }, RUNG_MS);
    }
    onSegment?.(i);
  }
  if (idx !== currentIndex) lastCounted = 0;
  currentIndex = idx;
  if (idx >= segments.length) {
    finish();
    return;
  }
  const seg = segments[idx];
  // "three, two, one" over the end of a lead-in segment.
  if (seg.countdown && remaining <= 3 && remaining >= 1 && remaining !== lastCounted) {
    lastCounted = remaining;
    say(['one', 'two', 'three'][remaining - 1]);
  }
  if (remaining !== snapshot.remaining || idx !== snapshot.segmentIndex) {
    emit({ remaining, duration: seg.seconds, label: seg.label, kind: seg.kind ?? 'single', segmentIndex: idx });
    showProgress(seg.label, remaining);
  }
}

function clearTicker() {
  if (interval) clearInterval(interval);
  interval = null;
}

/* ------------------------------------------------------------------ notifications */

/**
 * Identifiers are deliberately stable and reused: delivering an alert under an identifier that is
 * already in the tray replaces it, so a session of rest timers leaves one "time is up" behind
 * instead of a stack of them.
 */
const ALERT_ID = (i: number) => `freefit-timer-alert-${i}`;
/** Long enough for a mid-sequence alert to be seen and heard before the countdown card takes over. */
const RUNG_MS = 4000;
const PROGRESS_ID = 'freefit-timer-progress';
/** Channel settings are fixed once Android has created the channel, so the id carries a version. */
const PROGRESS_CHANNEL = 'timer-progress-1';
const alertChannelId = (tone: ToneId) => `timer-${tone}-2`;

let notificationsGranted = false;
let progressChannelId: string | undefined;

/** Highest alert index this session has put in the tray, so clearing it can reach all of them. */
let highestAlert = 0;

const dismissAlert = (i: number) => void Notifications.dismissNotificationAsync(ALERT_ID(i)).catch(() => {});

/** Asked for on launch rather than at the first timer, so a locked-screen bell is never the test. */
async function prepareNotifications() {
  try {
    const perm = await Notifications.getPermissionsAsync();
    notificationsGranted = perm.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (notificationsGranted) progressChannelId = await ensureProgressChannel();
  } catch {}
}
void prepareNotifications();

async function cancelScheduled() {
  const ids = notificationIds;
  notificationIds = [];
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
}

/**
 * Clear what we've already put in the tray. Called when a new timer starts, when one is stopped,
 * and on return to the app, but never on a natural finish, where the alert that has just rung is
 * the whole point.
 */
function clearTray() {
  for (let i = 0; i <= highestAlert; i++) dismissAlert(i);
  clearProgress();
}

/** Android 8+ picks the sound from the channel, so keep one channel per tone. */
async function ensureChannel(tone: (typeof TONES)[number]): Promise<string | undefined> {
  if (Platform.OS !== 'android') return undefined;
  const id = alertChannelId(tone.id);
  await Notifications.setNotificationChannelAsync(id, {
    name: `Timer · ${tone.label}`,
    importance: Notifications.AndroidImportance.MAX,
    sound: IN_EXPO_GO ? undefined : tone.notificationSound,
    vibrationPattern: [0, 250, 250, 250],
    // The bell is the point of the app, so it goes out on the alarm stream, which plays through
    // the ringer switch, with audibility enforced and Do Not Disturb bypassed.
    bypassDnd: true,
    audioAttributes: {
      usage: Notifications.AndroidAudioUsage.ALARM,
      flags: { enforceAudibility: true, requestHardwareAudioVideoSynchronization: false },
    },
  }).catch(() => {});
  return id;
}

/** A silent, low-importance channel: the countdown notification rewrites itself every second. */
async function ensureProgressChannel(): Promise<string | undefined> {
  if (Platform.OS !== 'android') return undefined;
  await Notifications.setNotificationChannelAsync(PROGRESS_CHANNEL, {
    name: 'Timer countdown',
    importance: Notifications.AndroidImportance.LOW,
    sound: null,
    enableVibrate: false,
    enableLights: false,
    showBadge: false,
    vibrationPattern: null,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  }).catch(() => {});
  return PROGRESS_CHANNEL;
}

let lastProgressBody = '';
/** Bumped on every clear, so an update still in flight can tell it is no longer wanted. */
let progressGen = 0;

/**
 * The live countdown, as a notification: one entry that rewrites itself each second so the time
 * left is readable from the lock screen. Only while the app is away: in the foreground the
 * screen itself shows the timer and the notification would be noise.
 */
function showProgress(label: string, remaining: number) {
  if (!notificationsGranted || AppState.currentState === 'active') return;
  // No "step 3 of 21": the segment labels carry their own position ("Rest · 2/12"), and a step
  // count of a resumed sequence means nothing to the person holding the phone.
  const title = withSubject(label);
  const body = `${formatDuration(remaining)} left`;
  if (`${title}|${body}` === lastProgressBody) return;
  lastProgressBody = `${title}|${body}`;
  const gen = ++progressGen;
  void Notifications.scheduleNotificationAsync({
    identifier: PROGRESS_ID,
    content: {
      title,
      body,
      sound: false,
      // Android: ongoing, so it sits quietly at the top rather than being swiped away mid-set.
      sticky: true,
      autoDismiss: false,
      // iOS: refresh it in place without lighting the screen or buzzing, once a second.
      interruptionLevel: 'passive',
    },
    trigger: progressChannelId ? { channelId: progressChannelId } : null,
  })
    // The timer can end while this is still in flight; an ongoing notification left behind by
    // that race can't even be swiped away on Android, so clear it again once it has landed.
    .then(() => {
      if (gen !== progressGen) dropProgress();
    })
    .catch(() => {});
}

function dropProgress() {
  void Notifications.cancelScheduledNotificationAsync(PROGRESS_ID).catch(() => {});
  void Notifications.dismissNotificationAsync(PROGRESS_ID).catch(() => {});
}

function clearProgress() {
  progressGen++;
  lastProgressBody = '';
  dropProgress();
}

async function scheduleNotifications(segs: Segment[], finalTitle: string) {
  const gen = ++scheduleGen;
  const ids: string[] = [];
  const stale = () => gen !== scheduleGen;
  try {
    if (!notificationsGranted) {
      const perm = await Notifications.getPermissionsAsync();
      notificationsGranted = perm.granted || (await Notifications.requestPermissionsAsync()).granted;
      if (notificationsGranted && !progressChannelId) progressChannelId = await ensureProgressChannel();
    }
    if (stale()) return;
    if (!notificationsGranted) {
      if (!warnedAboutPermission) {
        warnedAboutPermission = true;
        Alert.alert(
          'Timer alerts are off',
          'Notifications are disabled, so the timer can only sound while the app is open. Turn them on in Settings to hear it with the screen locked.',
        );
      }
      return;
    }
    const tone = TONES.find((t) => t.id === currentTone()) ?? TONES[0];
    const sound = IN_EXPO_GO ? 'default' : tone.notificationSound;
    const channelId = await ensureChannel(tone);
    let acc = 0;
    for (let i = 0; i < segs.length; i++) {
      acc += segs[i].seconds;
      const last = i === segs.length - 1;
      // A silent hand-over needs no alert of its own: the next segment's end carries one.
      if (segs[i].silentEnd && !last) continue;
      const id = await Notifications.scheduleNotificationAsync({
        identifier: ALERT_ID(i),
        content: {
          title: last ? finalTitle : withSubject(segs[i + 1].label),
          body: last ? 'Time is up.' : `${segs[i].label} done`,
          sound,
          // Breaks through Focus modes when the app has the Time Sensitive entitlement; without
          // it (ad-hoc profiles don't carry it) iOS quietly delivers this as a normal alert.
          interruptionLevel: 'timeSensitive',
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(acc)), channelId },
      });
      ids.push(id);
      highestAlert = Math.max(highestAlert, i);
      if (stale()) break;
    }
    if (stale()) {
      // The timer was stopped/restarted while we were still scheduling: don't leave orphans behind.
      await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
      return;
    }
    notificationIds = ids;
  } catch {
    // Notifications are best-effort (e.g. not available in this runtime); the in-app tone still works.
  }
}

/* ------------------------------------------------------------------ tones */

/** Resolves once the tone that is ringing has finished, so nothing is ever spoken over the bell. */
let tonePending: Promise<void> = Promise.resolve();

/**
 * Play a tone now (also used by the settings screen to preview), resolving when the sample ends. A
 * fresh player per play: a reused expo-audio player that has reached the end ignores `play()` until
 * an (async) seek lands, which made every tone after the first one silent.
 */
export function playTone(id: ToneId = currentTone()): Promise<void> {
  const done = new Promise<void>((resolve) => {
    try {
      applyAudioMode();
      const tone = TONES.find((t) => t.id === id) ?? TONES[0];
      const player: AudioPlayer = createAudioPlayer(tone.source);
      let released = false;
      let nudges = 0;
      const release = () => {
        if (released) return;
        released = true;
        sub.remove();
        try {
          player.remove();
        } catch {}
        resolve();
      };
      const sub = player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) {
          release();
        } else if (status.isLoaded && !status.playing && nudges < 3) {
          // A `play()` issued before the asset finished loading is simply dropped, which is how
          // the bell went missing now and then. Ask again as soon as the player says it is ready.
          nudges++;
          try {
            player.play();
          } catch {}
        }
      });
      setTimeout(release, 10_000); // safety net if the finish event never arrives
      player.play();
    } catch {
      resolve();
    }
  });
  tonePending = done;
  if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  return done;
}

/** Run `cb` once the bell has stopped ringing (immediately if none is). */
export function afterTone(cb: () => void) {
  tonePending.then(cb, cb);
}

/* ------------------------------------------------------------------ lifecycle */

function reset(finished = false) {
  clearTicker();
  releaseAudio('timer');
  // A natural finish is still ringing its bell (see `finish`); anything else silences it.
  if (!finished) {
    tailGen++;
    releaseAudio('tail');
    stopSpeaking();
  }
  scheduleGen++;
  // A natural finish lands a few milliseconds before its own alert is due (the alert was
  // scheduled a moment after the countdown started), so cancelling here would kill it unseen:
  // with the screen locked there was never a "done" alert at all. Let it fire; in the
  // foreground the notification handler keeps it silent and out of the tray anyway.
  if (finished) notificationIds = [];
  else void cancelScheduled();
  clearProgress();
  deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
  segments = [];
  onSegment = null;
  finalSay = null;
}

function finish() {
  const cb = onComplete;
  onComplete = null;
  // Keep the session up until the final bell and its line have played, and a moment beyond, so a
  // chain (stretch auto mode) has time to start its next step before anything lets go.
  const gen = ++tailGen;
  holdAudio('tail');
  void announcing.then(() =>
    setTimeout(() => {
      if (gen === tailGen) releaseAudio('tail');
    }, TAIL_GRACE_MS),
  );
  // The alert that is ringing (or about to) stays in the tray.
  reset(true);
  emit({ ...IDLE, duration: snapshot.duration });
  cb?.();
}

type Opts = {
  tag?: string;
  /** The alert's title when the countdown ends ("Bow Pose done"). */
  title?: string;
  /** Spoken when the whole sequence finishes. */
  sayOnComplete?: string;
  /** Names the sequence in the lock-screen countdown and alerts, ahead of each segment's label. */
  subject?: string;
  onSegment?: (index: number) => void;
  onComplete?: () => void;
};

let finalSay: string | null = null;

/** What the whole sequence is ("Bear Crawl"), when its segment labels don't say ("Rest · 2/12"). */
let subject: string | null = null;
const withSubject = (label: string) => (subject ? `${subject} · ${label}` : label);

/** Run several segments back to back (e.g. work/rest rounds), beeping at every boundary. */
export function startSequence(segs: Segment[], opts: Opts = {}) {
  // Held across the reset, so the silent loop never stops between one countdown and the next.
  holdAudio('starting');
  clearTray();
  reset();
  if (segs.length === 0) {
    releaseAudio('starting');
    return;
  }
  segments = segs;
  startedAt = Date.now();
  currentIndex = 0;
  lastCounted = 0;
  finalSay = opts.sayOnComplete ?? null;
  subject = opts.subject ?? null;
  onSegment = opts.onSegment ?? null;
  onComplete = opts.onComplete ?? null;
  say(segs[0].say);
  emit({
    running: true,
    remaining: segs[0].seconds,
    duration: segs[0].seconds,
    tag: opts.tag ?? null,
    label: segs[0].label,
    kind: segs[0].kind ?? 'single',
    segmentIndex: 0,
    segmentCount: segs.length,
  });
  interval = setInterval(tick, 250);
  holdAudio('timer');
  releaseAudio('starting');
  void scheduleNotifications(segs, opts.title ?? 'Time is up');
  if (segs.length > 1) activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
}

/**
 * Single countdown (rest timer, one stretch side). `label` is what is running, shown on the
 * lock-screen countdown while it does; `title` is what the alert says once it is over. They
 * used to be one string, so a running stretch counted down under "Bow Pose done".
 */
export function startTimer(seconds: number, opts: Omit<Opts, 'onSegment'> & { label?: string } = {}) {
  startSequence([{ label: opts.label ?? 'Rest', seconds, kind: 'single' }], opts);
}

export function stopTimer() {
  onComplete = null;
  clearTray();
  reset();
  emit({ ...IDLE });
}

const REST_TAGS = [null, 'superset', 'final'];

/** Stop a running rest countdown of any kind; leaves a stretch or HIIT sequence alone. */
export function stopRestTimer() {
  if (snapshot.running && REST_TAGS.includes(snapshot.tag)) stopTimer();
}

// A call or another app's audio can deactivate our session; re-assert it (and catch up the
// countdown) whenever we come back to the foreground.
AppState.addEventListener('change', (state) => {
  if (state !== 'active') return;
  applyAudioMode();
  // Back in the app, the screen is the timer: anything we left in the tray is stale.
  clearTray();
  if (snapshot.running) tick();
});

export function useTimer(): TimerSnapshot {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
  );
}
