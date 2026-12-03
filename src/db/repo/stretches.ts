import { db } from '..';
import { notify } from '../live';
import { activeScheduleId } from './schedules';
import { DEFAULT_STRETCH_AREA, type StretchArea } from '../../domain/stretchAreas';
import { renumber, swapPosition } from './templates';

export type Stretch = {
  id: number;
  name: string;
  twoSided: boolean;
  /** Body part it belongs to in the catalogue. */
  area: StretchArea;
  /** Suggested hold when added to a routine/day: per side for two-sided stretches. */
  defaultSeconds: number;
  /** When > 0 the stretch is counted, not held: that many reps per side, tapped when done. */
  defaultReps: number;
};
export type StretchSummary = Stretch & { useCount: number };
export type StretchTemplate = { id: number; name: string; position: number; itemCount: number };
/** A stretch inside a routine or a logged day; name/twoSided come from the catalogue entry. */
export type StretchItem = {
  id: number;
  stretchId: number;
  name: string;
  twoSided: boolean;
  area: StretchArea;
  seconds: number;
  /** > 0 → counted rather than held (see `Stretch.defaultReps`). */
  reps: number;
  position: number;
  done: boolean;
  /** Two-sided only: the first side has been held for its time. */
  sideDone: boolean;
};
export type StretchSession = { id: number; date: string; templateId: number | null; templateName: string | null };

const DEFAULT_SECONDS = 60;

const areaOf = (value: string | null): StretchArea => (value && value.trim() ? value : DEFAULT_STRETCH_AREA);

type ItemRow = Omit<StretchItem, 'twoSided' | 'done' | 'sideDone' | 'area'> & { twoSided: number; done: number; sideDone: number; area: string };
const toItem = (r: ItemRow): StretchItem => ({ ...r, area: areaOf(r.area), twoSided: r.twoSided === 1, done: r.done === 1, sideDone: r.sideDone === 1 });

type StretchRow = Omit<Stretch, 'twoSided' | 'area'> & { twoSided: number; area: string };
const toStretch = <T extends StretchRow>(r: T) => ({ ...r, area: areaOf(r.area), twoSided: r.twoSided === 1 });

// --- catalogue ------------------------------------------------------------------

export function listStretches(): StretchSummary[] {
  return db
    .getAllSync<StretchRow & { useCount: number }>(
      `SELECT s.id, s.name, s.two_sided AS twoSided, s.area, s.default_seconds AS defaultSeconds, s.default_reps AS defaultReps, COUNT(i.id) AS useCount
         FROM stretches s
         LEFT JOIN stretch_items i ON i.stretch_id = s.id AND i.done = 1
        GROUP BY s.id
        ORDER BY s.name COLLATE NOCASE`,
    )
    .map(toStretch);
}

export function getStretch(id: number): Stretch | null {
  const r = db.getFirstSync<StretchRow>(
    'SELECT id, name, two_sided AS twoSided, area, default_seconds AS defaultSeconds, default_reps AS defaultReps FROM stretches WHERE id = ?',
    id,
  );
  return r ? toStretch(r) : null;
}

export function createStretch(name: string, twoSided: boolean, area: StretchArea, defaultReps = 0): number {
  const res = db.runSync(
    'INSERT INTO stretches (name, two_sided, area, default_reps) VALUES (?, ?, ?, ?)',
    name.trim(),
    twoSided ? 1 : 0,
    area,
    Math.max(0, Math.round(defaultReps)),
  );
  notify();
  return Number(res.lastInsertRowId);
}

export function updateStretch(id: number, name: string, twoSided: boolean, area: StretchArea, defaultReps = 0) {
  db.runSync(
    'UPDATE stretches SET name = ?, two_sided = ?, area = ?, default_reps = ? WHERE id = ?',
    name.trim(),
    twoSided ? 1 : 0,
    area,
    Math.max(0, Math.round(defaultReps)),
    id,
  );
  notify();
}

/** Removes the stretch from every routine and logged day too (cascade), keeping their order and lock state sane. */
export function deleteStretch(id: number) {
  db.withTransactionSync(() => {
    const sessions = db.getAllSync<{ id: number }>('SELECT DISTINCT session_id AS id FROM stretch_items WHERE stretch_id = ?', id).map((r) => r.id);
    const templates = db.getAllSync<{ id: number }>('SELECT DISTINCT template_id AS id FROM stretch_template_items WHERE stretch_id = ?', id).map((r) => r.id);
    db.runSync('DELETE FROM stretches WHERE id = ?', id);
    for (const t of templates) renumber('stretch_template_items', 'position', 'template_id = ?', [t]);
    for (const s of sessions) {
      renumber('stretch_items', 'position', 'session_id = ?', [s]);
      dropSessionIfEmpty(s);
    }
  });
  notify();
}

// --- routines (templates) --------------------------------------------------------

export function listStretchTemplates(): StretchTemplate[] {
  return db.getAllSync<StretchTemplate>(
    `SELECT t.id, t.name, t.position, COUNT(i.id) AS itemCount
       FROM stretch_templates t
       LEFT JOIN stretch_template_items i ON i.template_id = t.id
      WHERE t.schedule_id = (SELECT id FROM schedules WHERE kind = 'stretch' AND active = 1)
      GROUP BY t.id
      ORDER BY t.position`,
  );
}

export function getStretchTemplate(id: number): StretchTemplate | null {
  return (
    db.getFirstSync<StretchTemplate>(
      `SELECT t.id, t.name, t.position, COUNT(i.id) AS itemCount
         FROM stretch_templates t
         LEFT JOIN stretch_template_items i ON i.template_id = t.id
        WHERE t.id = ?
        GROUP BY t.id`,
      id,
    ) ?? null
  );
}

export function getStretchTemplateItems(templateId: number): StretchItem[] {
  return db
    .getAllSync<ItemRow>(
      `SELECT i.id, i.stretch_id AS stretchId, s.name, s.two_sided AS twoSided, s.area, i.seconds, i.reps, i.position, 0 AS done, 0 AS sideDone
         FROM stretch_template_items i
         JOIN stretches s ON s.id = i.stretch_id
        WHERE i.template_id = ?
        ORDER BY i.position`,
      templateId,
    )
    .map(toItem);
}

export function getStretchTemplateItem(id: number): StretchItem | null {
  const r = db.getFirstSync<ItemRow>(
    `SELECT i.id, i.stretch_id AS stretchId, s.name, s.two_sided AS twoSided, s.area, i.seconds, i.reps, i.position, 0 AS done, 0 AS sideDone
       FROM stretch_template_items i JOIN stretches s ON s.id = i.stretch_id WHERE i.id = ?`,
    id,
  );
  return r ? toItem(r) : null;
}

export function createStretchTemplate(name: string, scheduleId = activeScheduleId('stretch')): number {
  const next = db.getFirstSync<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM stretch_templates WHERE schedule_id = ?', scheduleId)!.n;
  const res = db.runSync('INSERT INTO stretch_templates (name, position, schedule_id) VALUES (?, ?, ?)', name, next, scheduleId);
  notify();
  return Number(res.lastInsertRowId);
}

export function renameStretchTemplate(id: number, name: string) {
  db.runSync('UPDATE stretch_templates SET name = ? WHERE id = ?', name, id);
  notify();
}

export function deleteStretchTemplate(id: number) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM stretch_templates WHERE id = ?', id);
    renumber('stretch_templates', 'position', '1 = 1', []);
  });
  notify();
}

export function moveStretchTemplate(id: number, direction: -1 | 1) {
  swapPosition('stretch_templates', '1 = 1', [], id, direction);
  notify();
}

/** Hold time when added: the catalogue's suggestion, doubled for two-sided stretches so each side gets it. */
function defaultSeconds(stretchId: number): number {
  const s = getStretch(stretchId);
  if (!s) return DEFAULT_SECONDS;
  const per = s.defaultSeconds > 0 ? s.defaultSeconds : DEFAULT_SECONDS;
  return s.twoSided ? per * 2 : per;
}

/** Reps when added: a counted stretch carries its rep count, a held one carries none. */
const defaultReps = (stretchId: number) => getStretch(stretchId)?.defaultReps ?? 0;

/** Switch an item between held and counted, or change the count. */
export function setStretchItemReps(id: number, reps: number, table: 'stretch_items' | 'stretch_template_items' = 'stretch_items') {
  db.runSync(`UPDATE ${table} SET reps = ? WHERE id = ?`, Math.max(0, Math.round(reps)), id);
  notify();
}

export function addStretchTemplateItem(templateId: number, stretchId: number): number {
  const next = db.getFirstSync<{ n: number }>(
    'SELECT COALESCE(MAX(position), -1) + 1 AS n FROM stretch_template_items WHERE template_id = ?',
    templateId,
  )!.n;
  const res = db.runSync(
    'INSERT INTO stretch_template_items (template_id, stretch_id, seconds, reps, position) VALUES (?, ?, ?, ?, ?)',
    templateId,
    stretchId,
    defaultSeconds(stretchId),
    defaultReps(stretchId),
    next,
  );
  notify();
  return Number(res.lastInsertRowId);
}

export function updateStretchTemplateItem(id: number, seconds: number) {
  db.runSync('UPDATE stretch_template_items SET seconds = ? WHERE id = ?', Math.max(10, Math.round(seconds)), id);
  notify();
}

export function removeStretchTemplateItem(id: number) {
  db.runSync('UPDATE stretch_items SET template_item_id = NULL WHERE template_item_id = ?', id);
  db.withTransactionSync(() => {
    const row = db.getFirstSync<{ template_id: number }>('SELECT template_id FROM stretch_template_items WHERE id = ?', id);
    db.runSync('DELETE FROM stretch_template_items WHERE id = ?', id);
    if (row) renumber('stretch_template_items', 'position', 'template_id = ?', [row.template_id]);
  });
  notify();
}

export function moveStretchTemplateItem(id: number, direction: -1 | 1) {
  const row = db.getFirstSync<{ template_id: number }>('SELECT template_id FROM stretch_template_items WHERE id = ?', id);
  if (!row) return;
  swapPosition('stretch_template_items', 'template_id = ?', [row.template_id], id, direction);
  notify();
}

// --- sessions (a day's stretching) -------------------------------------------

export function getStretchSession(date: string): StretchSession | null {
  return (
    db.getFirstSync<StretchSession>(
      `SELECT s.id, s.date, s.template_id AS templateId, t.name AS templateName
         FROM stretch_sessions s
         LEFT JOIN stretch_templates t ON t.id = s.template_id
        WHERE s.date = ?`,
      date,
    ) ?? null
  );
}

export function getStretchItems(sessionId: number): StretchItem[] {
  return db
    .getAllSync<ItemRow>(
      `SELECT i.id, i.stretch_id AS stretchId, s.name, s.two_sided AS twoSided, s.area, i.seconds, i.reps, i.position, i.done, i.side_done AS sideDone
         FROM stretch_items i
         JOIN stretches s ON s.id = i.stretch_id
        WHERE i.session_id = ?
        ORDER BY i.position`,
      sessionId,
    )
    .map(toItem);
}

export function getStretchItem(id: number): StretchItem | null {
  const r = db.getFirstSync<ItemRow>(
    `SELECT i.id, i.stretch_id AS stretchId, s.name, s.two_sided AS twoSided, s.area, i.seconds, i.reps, i.position, i.done, i.side_done AS sideDone
       FROM stretch_items i JOIN stretches s ON s.id = i.stretch_id WHERE i.id = ?`,
    id,
  );
  return r ? toItem(r) : null;
}

export function lastLockedStretchTemplateBefore(date: string): number | null {
  const row = db.getFirstSync<{ templateId: number }>(
    'SELECT template_id AS templateId FROM stretch_sessions WHERE template_id IS NOT NULL AND date < ? ORDER BY date DESC LIMIT 1',
    date,
  );
  return row ? row.templateId : null;
}

function ensureSession(date: string): number {
  const existing = db.getFirstSync<{ id: number }>('SELECT id FROM stretch_sessions WHERE date = ?', date);
  if (existing) return existing.id;
  return Number(db.runSync('INSERT INTO stretch_sessions (date) VALUES (?)', date).lastInsertRowId);
}

function insertItem(sessionId: number, stretchId: number, seconds: number, reps: number, templateItemId: number | null = null): number {
  const next = db.getFirstSync<{ n: number }>(
    'SELECT COALESCE(MAX(position), -1) + 1 AS n FROM stretch_items WHERE session_id = ?',
    sessionId,
  )!.n;
  return Number(
    db.runSync(
      'INSERT INTO stretch_items (session_id, stretch_id, seconds, reps, position, from_template, template_item_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      sessionId,
      stretchId,
      seconds,
      reps,
      next,
      templateItemId === null ? 0 : 1,
      templateItemId,
    ).lastInsertRowId,
  );
}

/**
 * Lock a routine in for a day and copy its stretches across. Returns the new item ids in routine
 * order so the caller can start the timer on the one that was tapped.
 */
export function lockInStretchTemplate(date: string, templateId: number): number[] {
  const ids: number[] = [];
  db.withTransactionSync(() => {
    const sessionId = ensureSession(date);
    db.runSync('UPDATE stretch_sessions SET template_id = ?, locked_at = ? WHERE id = ?', templateId, new Date().toISOString(), sessionId);
    for (const item of getStretchTemplateItems(templateId)) ids.push(insertItem(sessionId, item.stretchId, item.seconds, item.reps, item.id));
  });
  notify();
  return ids;
}

/**
 * Add a stretch to a day. A day that came from a routine keeps it in step: the stretch joins the
 * routine too and the two rows are linked, so later edits travel with it.
 */
export function addStretchItem(date: string, stretchId: number) {
  db.withTransactionSync(() => {
    const sessionId = ensureSession(date);
    const templateId = db.getFirstSync<{ id: number | null }>('SELECT template_id AS id FROM stretch_sessions WHERE id = ?', sessionId)?.id ?? null;
    const templateItemId = templateId === null ? null : addStretchTemplateItem(templateId, stretchId);
    insertItem(sessionId, stretchId, defaultSeconds(stretchId), defaultReps(stretchId), templateItemId);
  });
  notify();
}

/**
 * Point a logged day at a routine (used when a day is saved as one). With `itemId`/`templateItemId`
 * it links one row to its new routine item instead.
 */
export function linkStretchSessionToTemplate(sessionId: number, templateId: number, itemId?: number, templateItemId?: number) {
  if (itemId !== undefined && templateItemId !== undefined) {
    db.runSync('UPDATE stretch_items SET template_item_id = ?, from_template = 1 WHERE id = ?', templateItemId, itemId);
  } else {
    db.runSync('UPDATE stretch_sessions SET template_id = ?, locked_at = COALESCE(locked_at, ?) WHERE id = ?', templateId, new Date().toISOString(), sessionId);
  }
  notify();
}

export function updateStretchItem(id: number, seconds: number) {
  db.runSync('UPDATE stretch_items SET seconds = ? WHERE id = ?', Math.max(10, Math.round(seconds)), id);
  notify();
}

/** First side of a two-sided stretch finished; the item stays un-done until the other side runs. */
export function setStretchSideDone(id: number) {
  db.runSync('UPDATE stretch_items SET side_done = 1 WHERE id = ?', id);
  notify();
}

export function setStretchItemDone(id: number, done: boolean) {
  db.withTransactionSync(() => {
    db.runSync('UPDATE stretch_items SET done = ?, side_done = ? WHERE id = ?', done ? 1 : 0, done ? 1 : 0, id);
    if (!done) {
      const row = db.getFirstSync<{ session_id: number }>('SELECT session_id FROM stretch_items WHERE id = ?', id);
      if (row) unlockIfNothingDone(row.session_id);
    }
  });
  notify();
}

/** Mirror of the workout rule: un-ticking the last done stretch reverses the lock-in. */
function unlockIfNothingDone(sessionId: number) {
  const s = db.getFirstSync<{ template_id: number | null }>('SELECT template_id FROM stretch_sessions WHERE id = ?', sessionId);
  if (!s?.template_id) return;
  const anyDone = db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM stretch_items WHERE session_id = ? AND done = 1', sessionId)!.n;
  if (anyDone > 0) return;
  db.runSync('DELETE FROM stretch_items WHERE session_id = ? AND from_template = 1', sessionId);
  db.runSync('UPDATE stretch_sessions SET template_id = NULL, locked_at = NULL WHERE id = ?', sessionId);
  const remaining = db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM stretch_items WHERE session_id = ?', sessionId)!.n;
  if (remaining === 0) db.runSync('DELETE FROM stretch_sessions WHERE id = ?', sessionId);
  else renumber('stretch_items', 'position', 'session_id = ?', [sessionId]);
}

/** Removing an item is a deliberate edit of the day; only an empty day drops its session. */
/** How many stretches are ticked (or half-done) on a day. */
export function doneStretchCount(date: string): number {
  return db.getFirstSync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM stretch_items i JOIN stretch_sessions s ON s.id = i.session_id
      WHERE s.date = ? AND (i.done = 1 OR i.side_done = 1)`,
    date,
  )!.n;
}

/** Reverse a lock-in when nothing has been done yet; false (and no change) once something has. */
export function unlockStretchDay(date: string): boolean {
  const session = getStretchSession(date);
  if (!session?.templateId) return true;
  if (doneStretchCount(date) > 0) return false;
  db.withTransactionSync(() => unlockIfNothingDone(session.id));
  notify();
  return true;
}

/** Removing it from the day removes it from the routine it came from too. */
export function removeStretchItem(id: number) {
  db.withTransactionSync(() => {
    const row = db.getFirstSync<{ session_id: number; template_item_id: number | null }>(
      'SELECT session_id, template_item_id FROM stretch_items WHERE id = ?',
      id,
    );
    db.runSync('DELETE FROM stretch_items WHERE id = ?', id);
    if (row?.template_item_id) {
      const t = db.getFirstSync<{ template_id: number }>('SELECT template_id FROM stretch_template_items WHERE id = ?', row.template_item_id);
      db.runSync('DELETE FROM stretch_template_items WHERE id = ?', row.template_item_id);
      if (t) renumber('stretch_template_items', 'position', 'template_id = ?', [t.template_id]);
    }
    if (row) {
      renumber('stretch_items', 'position', 'session_id = ?', [row.session_id]);
      dropSessionIfEmpty(row.session_id);
    }
  });
  notify();
}

function dropSessionIfEmpty(sessionId: number) {
  const remaining = db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM stretch_items WHERE session_id = ?', sessionId)!.n;
  if (remaining === 0) db.runSync('DELETE FROM stretch_sessions WHERE id = ?', sessionId);
}
