import { db } from '..';
import { notify } from '../live';
import type { CalendarKind } from '../../navigation/types';

/**
 * The routine a day should use, chosen by hand instead of taken from the cycle. One row per
 * (date, tab); it only matters until the day is locked in, and old days are pruned as new
 * choices are made.
 */
export function getPlannedTemplateId(kind: CalendarKind, date: string): number | null {
  return db.getFirstSync<{ id: number }>('SELECT template_id AS id FROM day_plans WHERE date = ? AND kind = ?', date, kind)?.id ?? null;
}

export function setPlannedTemplate(kind: CalendarKind, date: string, templateId: number) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM day_plans WHERE date < ?', date);
    db.runSync(
      'INSERT INTO day_plans (date, kind, template_id) VALUES (?, ?, ?) ON CONFLICT(date, kind) DO UPDATE SET template_id = excluded.template_id',
      date,
      kind,
      templateId,
    );
  });
  notify();
}

export function clearPlannedTemplate(kind: CalendarKind, date: string) {
  db.runSync('DELETE FROM day_plans WHERE date = ? AND kind = ?', date, kind);
  notify();
}
