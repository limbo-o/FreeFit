import { lastLockedHiitTemplateBefore, listHiitTemplates, type HiitTemplate } from '../db/repo/hiit';
import { listStretchTemplates, lastLockedStretchTemplateBefore, type StretchTemplate } from '../db/repo/stretches';
import { listTemplates, type Template } from '../db/repo/templates';
import { getPlannedTemplateId } from '../db/repo/dayPlans';
import { lastLockedTemplateBefore } from '../db/repo/workouts';

/**
 * Which template comes next in a cycle for a given day.
 *
 * Rule: take the template most recently locked in on an earlier day and suggest the one after it
 * in list order, wrapping round to the first. Nothing locked in yet → the first template. A
 * suggestion that is skipped simply stays suggested the next day because nothing moved the cycle.
 */
function nextInCycle<T extends { id: number }>(templates: T[], lastId: number | null): T | null {
  if (templates.length === 0) return null;
  if (lastId === null) return templates[0];
  const idx = templates.findIndex((t) => t.id === lastId);
  if (idx === -1) return templates[0]; // the last-used template has since been deleted
  return templates[(idx + 1) % templates.length];
}

/** A routine chosen for this day beats the cycle, until the day is locked in. */
function suggested<T extends { id: number }>(kind: 'workout' | 'stretch' | 'hiit', date: string, all: T[], lastId: number | null): T | null {
  const chosen = getPlannedTemplateId(kind, date);
  if (chosen !== null) {
    const match = all.find((t) => t.id === chosen);
    if (match) return match;
  }
  return nextInCycle(all, lastId);
}

export function suggestedTemplateForDate(date: string): Template | null {
  return suggested('workout', date, listTemplates(), lastLockedTemplateBefore(date));
}

export function suggestedStretchTemplateForDate(date: string): StretchTemplate | null {
  return suggested('stretch', date, listStretchTemplates(), lastLockedStretchTemplateBefore(date));
}

export function suggestedHiitTemplateForDate(date: string): HiitTemplate | null {
  return suggested('hiit', date, listHiitTemplates(), lastLockedHiitTemplateBefore(date));
}
