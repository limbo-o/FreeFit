import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { lastActivityOn } from '../db/repo/dayPreview';
import { todayKey } from '../domain/dates';

/**
 * The day both tabs are looking at. Module-level so the calendar modal can set it without
 * passing callbacks through navigation params.
 */
let date = todayKey();
let lastToday = date;
const listeners = new Set<() => void>();

export function setSelectedDate(next: string) {
  if (next === date) return;
  date = next;
  listeners.forEach((l) => l());
}

export function useSelectedDate(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => date,
  );
}

/** A day that saw a tick this recently is still being trained on, even past midnight. */
const STILL_TRAINING_MS = 3 * 60 * 60 * 1000;

// If the app was left on "today" and comes back to the foreground on a later day, follow it.
// Not while that day is still being trained on, though: a late session locked away during a
// rest and reopened after midnight stays on its own day, or the next tick would start a second
// one on the new day. `lastToday` is kept so a later return checks again.
AppState.addEventListener('change', (state) => {
  if (state !== 'active') return;
  const now = todayKey();
  if (now === lastToday) return;
  if (date === lastToday) {
    const last = lastActivityOn(date);
    if (last !== null && Date.now() - last < STILL_TRAINING_MS) return;
    setSelectedDate(now);
  }
  lastToday = now;
});
