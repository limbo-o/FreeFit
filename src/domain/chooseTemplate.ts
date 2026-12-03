import { Alert } from 'react-native';
import { setPlannedTemplate } from '../db/repo/dayPlans';
import { unlockHiitDay } from '../db/repo/hiit';
import { unlockStretchDay } from '../db/repo/stretches';
import { unlockDay } from '../db/repo/workouts';
import type { CalendarKind } from '../navigation/types';
import { todayKey } from './dates';

const UNLOCK: Record<CalendarKind, (date: string) => boolean> = {
  workout: unlockDay,
  stretch: unlockStretchDay,
  hiit: unlockHiitDay,
};

const NOUN: Record<CalendarKind, string> = { workout: 'workout', stretch: 'routine', hiit: 'routine' };

/**
 * Point a day at a routine instead of the one the cycle suggests. A day that is locked in but
 * untouched is un-locked first; once anything is ticked the day is a record of what was done,
 * so the switch is refused rather than throwing it away.
 */
export function chooseTemplateFor(kind: CalendarKind, date: string, templateId: number, name: string, onDone?: () => void) {
  const when = date === todayKey() ? 'today' : 'this day';
  Alert.alert(`Use ${name} ${when}?`, `It replaces the suggested ${NOUN[kind]} until you start it.`, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Use it',
      onPress: () => {
        if (!UNLOCK[kind](date)) {
          Alert.alert('Already started', `Un-tick what you have logged first, then pick a different ${NOUN[kind]}.`);
          return;
        }
        setPlannedTemplate(kind, date, templateId);
        onDone?.();
      },
    },
  ]);
}
