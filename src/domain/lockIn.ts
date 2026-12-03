import { getWorkout, lockInTemplate } from '../db/repo/workouts';
import { suggestedTemplateForDate } from './cycle';
import { todayKey } from './dates';
import { planTemplate } from './progression';

/**
 * Materialise today's suggested template without ticking anything: what editing the faded
 * plan (adding, removing or rearranging exercises) means. Returns true if a lock-in happened.
 */
export function lockInSuggestion(date: string): boolean {
  if (date !== todayKey() || getWorkout(date)?.templateId) return false;
  const suggestion = suggestedTemplateForDate(date);
  if (!suggestion) return false;
  lockInTemplate(date, suggestion.id, planTemplate(suggestion.id, date));
  return true;
}
