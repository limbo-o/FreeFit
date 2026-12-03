import { db } from '..';
import { notify } from '../live';

/**
 * A schedule is a named block of plans for one tab: a set of workout templates, or stretch
 * routines, or HIIT sessions. Exactly one per tab is active, and only the active one's plans are
 * listed, cycled or suggested. That is what lets a generated plan arrive as a new block you can
 * switch away from, rather than six templates sharing one cycle.
 *
 * The three tabs are independent, so swapping your lifting block leaves stretching alone.
 */

export type ScheduleKind = 'workout' | 'stretch' | 'hiit';

export type Schedule = { id: number; kind: ScheduleKind; name: string; position: number; active: boolean; planCount: number };

/** The table each kind's plans live in. Kept here so callers never build the name themselves. */
const PLAN_TABLE: Record<ScheduleKind, string> = {
  workout: 'templates',
  stretch: 'stretch_templates',
  hiit: 'hiit_templates',
};

type Row = Omit<Schedule, 'active'> & { active: number };

export function listSchedules(kind: ScheduleKind): Schedule[] {
  return db
    .getAllSync<Row>(
      `SELECT s.id, s.kind, s.name, s.position, s.active,
              (SELECT COUNT(*) FROM ${PLAN_TABLE[kind]} p WHERE p.schedule_id = s.id) AS planCount
         FROM schedules s
        WHERE s.kind = ?
        ORDER BY s.position`,
      kind,
    )
    .map((r) => ({ ...r, active: r.active === 1 }));
}

export function getSchedule(id: number): Schedule | null {
  const row = db.getFirstSync<Row>('SELECT id, kind, name, position, active, 0 AS planCount FROM schedules WHERE id = ?', id);
  return row ? { ...row, active: row.active === 1 } : null;
}

export function activeSchedule(kind: ScheduleKind): Schedule | null {
  const row = db.getFirstSync<Row>(
    `SELECT s.id, s.kind, s.name, s.position, s.active,
            (SELECT COUNT(*) FROM ${PLAN_TABLE[kind]} p WHERE p.schedule_id = s.id) AS planCount
       FROM schedules s WHERE s.kind = ? AND s.active = 1 LIMIT 1`,
    kind,
  );
  return row ? { ...row, active: true } : null;
}

/**
 * The id every new plan is filed under. A tab that has never had one gets a starter block made
 * here rather than at migration time, so an untouched tab stays empty in the schedules list.
 */
export function activeScheduleId(kind: ScheduleKind): number {
  const existing = db.getFirstSync<{ id: number }>('SELECT id FROM schedules WHERE kind = ? AND active = 1 LIMIT 1', kind);
  if (existing) return existing.id;
  return createSchedule(kind, 'My plan', true);
}

export function createSchedule(kind: ScheduleKind, name: string, activate = false): number {
  const next = db.getFirstSync<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM schedules WHERE kind = ?', kind)!.n;
  // A tab with nothing in it yet has no active block, so the first one always becomes active.
  const none = !db.getFirstSync<{ id: number }>('SELECT id FROM schedules WHERE kind = ? AND active = 1 LIMIT 1', kind);
  const id = Number(db.runSync('INSERT INTO schedules (kind, name, position, active) VALUES (?, ?, ?, 0)', kind, name, next).lastInsertRowId);
  if (activate || none) activate_(kind, id);
  notify();
  return id;
}

function activate_(kind: ScheduleKind, id: number) {
  db.runSync('UPDATE schedules SET active = 0 WHERE kind = ?', kind);
  db.runSync('UPDATE schedules SET active = 1 WHERE id = ?', id);
}

export function activateSchedule(id: number) {
  const s = getSchedule(id);
  if (!s) return;
  db.withTransactionSync(() => activate_(s.kind, id));
  notify();
}

export function renameSchedule(id: number, name: string) {
  db.runSync('UPDATE schedules SET name = ? WHERE id = ?', name, id);
  notify();
}

/**
 * Delete a block and everything filed under it. Logged days keep their own copy of what was
 * done, so history survives; only the plans go. The last block of a kind can't be deleted,
 * because the tab would have nowhere to put the next plan.
 */
export function deleteSchedule(id: number) {
  const s = getSchedule(id);
  if (!s) return;
  const siblings = listSchedules(s.kind);
  if (siblings.length <= 1) return;
  db.withTransactionSync(() => {
    db.runSync(`DELETE FROM ${PLAN_TABLE[s.kind]} WHERE schedule_id = ?`, id);
    db.runSync('DELETE FROM schedules WHERE id = ?', id);
    if (s.active) {
      const next = siblings.find((x) => x.id !== id);
      if (next) activate_(s.kind, next.id);
    }
  });
  notify();
}

/** Make a name unique within its tab, so "Push / Pull / Legs" generated twice reads clearly. */
export function uniqueScheduleName(kind: ScheduleKind, base: string): string {
  const taken = new Set(listSchedules(kind).map((s) => s.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; n < 50; n++) {
    const candidate = `${base} ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return base;
}
