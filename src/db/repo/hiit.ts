import { db } from '..';
import { notify } from '../live';
import { activeScheduleId } from './schedules';
import { DEFAULT_HIIT_CATEGORY, type HiitCategory } from '../../domain/hiitCategories';
import { renumber, swapPosition } from './templates';

export type HiitKind = 'interval' | 'steady';

/** Catalogue entry: a conditioning exercise with the shape it is usually done in (pre-fills a new block). */
export type HiitExercise = {
  id: number;
  name: string;
  category: HiitCategory;
  kind: HiitKind;
  workSeconds: number;
  restSeconds: number;
  rounds: number;
};
export type HiitExerciseSummary = HiitExercise & { useCount: number };
export type HiitExerciseInput = Omit<HiitExercise, 'id'>;

/** One block of a routine or a logged day: e.g. "Bike sprints 30s on / 90s off × 8" or "Treadmill 20:00 steady". */
export type HiitBlock = {
  id: number;
  name: string;
  kind: HiitKind;
  workSeconds: number;
  restSeconds: number;
  rounds: number;
  position: number;
  done: boolean;
  /** Rounds fully completed so far (session items only). */
  roundsDone: number;
};
export type HiitTemplate = { id: number; name: string; position: number; itemCount: number };
export type HiitSession = { id: number; date: string; templateId: number | null; templateName: string | null };

/** Keeps 2·rounds−1 boundary notifications under iOS's 64 pending-notification cap. */
export const MAX_ROUNDS = 30;

export type HiitBlockInput = { name: string; kind: HiitKind; workSeconds: number; restSeconds: number; rounds: number };

type Row = Omit<HiitBlock, 'done'> & { done: number };
const toBlock = (r: Row): HiitBlock => ({ ...r, done: r.done === 1 });
const clean = (b: HiitBlockInput): HiitBlockInput => ({
  name: b.name.trim(),
  kind: b.kind,
  workSeconds: Math.max(5, Math.round(b.workSeconds)),
  restSeconds: b.kind === 'steady' ? 0 : Math.max(0, Math.round(b.restSeconds)),
  rounds: b.kind === 'steady' ? 1 : Math.min(MAX_ROUNDS, Math.max(1, Math.round(b.rounds))),
});

/** Total time of a block, skipping the rest after the final round. */
export function blockSeconds(b: Pick<HiitBlock, 'kind' | 'workSeconds' | 'restSeconds' | 'rounds'>): number {
  if (b.kind === 'steady') return b.workSeconds;
  return b.rounds * b.workSeconds + Math.max(0, b.rounds - 1) * b.restSeconds;
}

/** Time still to go for a partly completed block. */
export function remainingSeconds(b: Pick<HiitBlock, 'kind' | 'workSeconds' | 'restSeconds' | 'rounds' | 'roundsDone' | 'done'>): number {
  if (b.done) return 0;
  if (b.kind === 'steady') return b.workSeconds;
  const left = Math.max(0, b.rounds - b.roundsDone);
  return left * b.workSeconds + Math.max(0, left - 1) * b.restSeconds;
}

// --- routines (templates) --------------------------------------------------------

// --- exercise catalogue ------------------------------------------------------------

type ExerciseRow = Omit<HiitExercise, 'category'> & { category: string };
const toExercise = <T extends ExerciseRow>(r: T) => ({ ...r, category: (r.category && r.category.trim() ? r.category : DEFAULT_HIIT_CATEGORY) as HiitCategory });

export function listHiitExercises(): HiitExerciseSummary[] {
  return db
    .getAllSync<ExerciseRow & { useCount: number }>(
      `SELECT e.id, e.name, e.category, e.kind, e.work_seconds AS workSeconds, e.rest_seconds AS restSeconds, e.rounds,
              (SELECT COUNT(*) FROM hiit_items i WHERE i.name = e.name COLLATE NOCASE AND i.done = 1) AS useCount
         FROM hiit_exercises e
        ORDER BY e.name COLLATE NOCASE`,
    )
    .map(toExercise);
}

export function getHiitExercise(id: number): HiitExercise | null {
  const r = db.getFirstSync<ExerciseRow>(
    'SELECT id, name, category, kind, work_seconds AS workSeconds, rest_seconds AS restSeconds, rounds FROM hiit_exercises WHERE id = ?',
    id,
  );
  return r ? toExercise(r) : null;
}

export function createHiitExercise(input: HiitExerciseInput): number {
  const res = db.runSync(
    'INSERT INTO hiit_exercises (name, category, kind, work_seconds, rest_seconds, rounds) VALUES (?, ?, ?, ?, ?, ?)',
    input.name.trim(),
    input.category,
    input.kind,
    input.workSeconds,
    input.restSeconds,
    input.rounds,
  );
  notify();
  return Number(res.lastInsertRowId);
}

export function updateHiitExercise(id: number, input: HiitExerciseInput) {
  db.runSync(
    'UPDATE hiit_exercises SET name = ?, category = ?, kind = ?, work_seconds = ?, rest_seconds = ?, rounds = ? WHERE id = ?',
    input.name.trim(),
    input.category,
    input.kind,
    input.workSeconds,
    input.restSeconds,
    input.rounds,
    id,
  );
  notify();
}

/** Blocks already logged or in routines keep their copied name/shape; only the catalogue entry goes. */
export function deleteHiitExercise(id: number) {
  db.runSync('DELETE FROM hiit_exercises WHERE id = ?', id);
  notify();
}

// --- routines (templates) ------------------------------------------------------------

export function listHiitTemplates(): HiitTemplate[] {
  return db.getAllSync<HiitTemplate>(
    `SELECT t.id, t.name, t.position, COUNT(i.id) AS itemCount
       FROM hiit_templates t LEFT JOIN hiit_template_items i ON i.template_id = t.id
      WHERE t.schedule_id = (SELECT id FROM schedules WHERE kind = 'hiit' AND active = 1)
      GROUP BY t.id ORDER BY t.position`,
  );
}

export function getHiitTemplate(id: number): HiitTemplate | null {
  return (
    db.getFirstSync<HiitTemplate>(
      `SELECT t.id, t.name, t.position, COUNT(i.id) AS itemCount
         FROM hiit_templates t LEFT JOIN hiit_template_items i ON i.template_id = t.id
        WHERE t.id = ? GROUP BY t.id`,
      id,
    ) ?? null
  );
}

const TEMPLATE_ITEM_COLS = 'id, name, kind, work_seconds AS workSeconds, rest_seconds AS restSeconds, rounds, position, 0 AS done, 0 AS roundsDone';

export function getHiitTemplateItems(templateId: number): HiitBlock[] {
  return db.getAllSync<Row>(`SELECT ${TEMPLATE_ITEM_COLS} FROM hiit_template_items WHERE template_id = ? ORDER BY position`, templateId).map(toBlock);
}

export function getHiitTemplateItem(id: number): HiitBlock | null {
  const r = db.getFirstSync<Row>(`SELECT ${TEMPLATE_ITEM_COLS} FROM hiit_template_items WHERE id = ?`, id);
  return r ? toBlock(r) : null;
}

export function createHiitTemplate(name: string, scheduleId = activeScheduleId('hiit')): number {
  const next = db.getFirstSync<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM hiit_templates WHERE schedule_id = ?', scheduleId)!.n;
  const res = db.runSync('INSERT INTO hiit_templates (name, position, schedule_id) VALUES (?, ?, ?)', name, next, scheduleId);
  notify();
  return Number(res.lastInsertRowId);
}

export function renameHiitTemplate(id: number, name: string) {
  db.runSync('UPDATE hiit_templates SET name = ? WHERE id = ?', name, id);
  notify();
}

export function deleteHiitTemplate(id: number) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM hiit_templates WHERE id = ?', id);
    renumber('hiit_templates', 'position', '1 = 1', []);
  });
  notify();
}

export function moveHiitTemplate(id: number, direction: -1 | 1) {
  swapPosition('hiit_templates', '1 = 1', [], id, direction);
  notify();
}

export function addHiitTemplateItem(templateId: number, input: HiitBlockInput): number {
  const b = clean(input);
  const next = db.getFirstSync<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM hiit_template_items WHERE template_id = ?', templateId)!.n;
  const res = db.runSync(
    'INSERT INTO hiit_template_items (template_id, name, kind, work_seconds, rest_seconds, rounds, position) VALUES (?, ?, ?, ?, ?, ?, ?)',
    templateId, b.name, b.kind, b.workSeconds, b.restSeconds, b.rounds, next,
  );
  notify();
  return Number(res.lastInsertRowId);
}

export function updateHiitTemplateItem(id: number, input: HiitBlockInput) {
  const b = clean(input);
  db.runSync('UPDATE hiit_template_items SET name = ?, kind = ?, work_seconds = ?, rest_seconds = ?, rounds = ? WHERE id = ?', b.name, b.kind, b.workSeconds, b.restSeconds, b.rounds, id);
  notify();
}

export function removeHiitTemplateItem(id: number) {
  db.runSync('UPDATE hiit_items SET template_item_id = NULL WHERE template_item_id = ?', id);
  db.withTransactionSync(() => {
    const row = db.getFirstSync<{ template_id: number }>('SELECT template_id FROM hiit_template_items WHERE id = ?', id);
    db.runSync('DELETE FROM hiit_template_items WHERE id = ?', id);
    if (row) renumber('hiit_template_items', 'position', 'template_id = ?', [row.template_id]);
  });
  notify();
}

// --- sessions (a day's HIIT) -------------------------------------------------------

export function getHiitSession(date: string): HiitSession | null {
  return (
    db.getFirstSync<HiitSession>(
      `SELECT s.id, s.date, s.template_id AS templateId, t.name AS templateName
         FROM hiit_sessions s LEFT JOIN hiit_templates t ON t.id = s.template_id WHERE s.date = ?`,
      date,
    ) ?? null
  );
}

const ITEM_COLS = 'id, name, kind, work_seconds AS workSeconds, rest_seconds AS restSeconds, rounds, position, done, rounds_done AS roundsDone';

export function getHiitItems(sessionId: number): HiitBlock[] {
  return db.getAllSync<Row>(`SELECT ${ITEM_COLS} FROM hiit_items WHERE session_id = ? ORDER BY position`, sessionId).map(toBlock);
}

export function getHiitItem(id: number): HiitBlock | null {
  const r = db.getFirstSync<Row>(`SELECT ${ITEM_COLS} FROM hiit_items WHERE id = ?`, id);
  return r ? toBlock(r) : null;
}

export function lastLockedHiitTemplateBefore(date: string): number | null {
  const row = db.getFirstSync<{ templateId: number }>(
    'SELECT template_id AS templateId FROM hiit_sessions WHERE template_id IS NOT NULL AND date < ? ORDER BY date DESC LIMIT 1',
    date,
  );
  return row ? row.templateId : null;
}

function ensureSession(date: string): number {
  const existing = db.getFirstSync<{ id: number }>('SELECT id FROM hiit_sessions WHERE date = ?', date);
  if (existing) return existing.id;
  return Number(db.runSync('INSERT INTO hiit_sessions (date) VALUES (?)', date).lastInsertRowId);
}

function insertItem(sessionId: number, b: HiitBlockInput, templateItemId: number | null = null): number {
  const next = db.getFirstSync<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM hiit_items WHERE session_id = ?', sessionId)!.n;
  return Number(
    db.runSync(
      'INSERT INTO hiit_items (session_id, name, kind, work_seconds, rest_seconds, rounds, position, from_template, template_item_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      sessionId, b.name, b.kind, b.workSeconds, b.restSeconds, b.rounds, next, templateItemId === null ? 0 : 1, templateItemId,
    ).lastInsertRowId,
  );
}

/** Lock a routine in for a day and copy its blocks across; returns the new item ids in order. */
export function lockInHiitTemplate(date: string, templateId: number): number[] {
  const ids: number[] = [];
  db.withTransactionSync(() => {
    const sessionId = ensureSession(date);
    db.runSync('UPDATE hiit_sessions SET template_id = ?, locked_at = ? WHERE id = ?', templateId, new Date().toISOString(), sessionId);
    for (const item of getHiitTemplateItems(templateId)) ids.push(insertItem(sessionId, item, item.id));
  });
  notify();
  return ids;
}

/**
 * Add a block to a day. A day that came from a routine keeps it in step: the block joins the
 * routine too and the two rows are linked, so later edits travel with it.
 */
export function addHiitItem(date: string, input: HiitBlockInput) {
  db.withTransactionSync(() => {
    const sessionId = ensureSession(date);
    const templateId = db.getFirstSync<{ id: number | null }>('SELECT template_id AS id FROM hiit_sessions WHERE id = ?', sessionId)?.id ?? null;
    const templateItemId = templateId === null ? null : addHiitTemplateItem(templateId, clean(input));
    insertItem(sessionId, clean(input), templateItemId);
  });
  notify();
}

/** Point a logged day at a routine (used when a day is saved as one), or link one row to its item. */
export function linkHiitSessionToTemplate(sessionId: number, templateId: number, itemId?: number, templateItemId?: number) {
  if (itemId !== undefined && templateItemId !== undefined) {
    db.runSync('UPDATE hiit_items SET template_item_id = ?, from_template = 1 WHERE id = ?', templateItemId, itemId);
  } else {
    db.runSync('UPDATE hiit_sessions SET template_id = ?, locked_at = COALESCE(locked_at, ?) WHERE id = ?', templateId, new Date().toISOString(), sessionId);
  }
  notify();
}

export function updateHiitItem(id: number, input: HiitBlockInput) {
  const b = clean(input);
  db.runSync('UPDATE hiit_items SET name = ?, kind = ?, work_seconds = ?, rest_seconds = ?, rounds = ? WHERE id = ?', b.name, b.kind, b.workSeconds, b.restSeconds, b.rounds, id);
  notify();
}

/** Persist how far through a block the user got; `done` marks the whole block finished. */
export function setHiitProgress(id: number, roundsDone: number, done: boolean) {
  db.withTransactionSync(() => {
    db.runSync('UPDATE hiit_items SET rounds_done = ?, done = ? WHERE id = ?', Math.max(0, roundsDone), done ? 1 : 0, id);
    if (!done && roundsDone === 0) {
      const row = db.getFirstSync<{ session_id: number }>('SELECT session_id FROM hiit_items WHERE id = ?', id);
      if (row) unlockIfNothingDone(row.session_id);
    }
  });
  notify();
}

/** Same rule as workouts/stretches: clearing the last bit of progress reverses the lock-in. */
function unlockIfNothingDone(sessionId: number) {
  const s = db.getFirstSync<{ template_id: number | null }>('SELECT template_id FROM hiit_sessions WHERE id = ?', sessionId);
  if (!s?.template_id) return;
  const any = db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM hiit_items WHERE session_id = ? AND (done = 1 OR rounds_done > 0)', sessionId)!.n;
  if (any > 0) return;
  db.runSync('DELETE FROM hiit_items WHERE session_id = ? AND from_template = 1', sessionId);
  db.runSync('UPDATE hiit_sessions SET template_id = NULL, locked_at = NULL WHERE id = ?', sessionId);
  const remaining = db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM hiit_items WHERE session_id = ?', sessionId)!.n;
  if (remaining === 0) db.runSync('DELETE FROM hiit_sessions WHERE id = ?', sessionId);
  else renumber('hiit_items', 'position', 'session_id = ?', [sessionId]);
}

/** Removing a block is a deliberate edit of the day; only an empty day drops its session. */
/** How many blocks are done (or part-done) on a day. */
export function doneHiitCount(date: string): number {
  return db.getFirstSync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM hiit_items i JOIN hiit_sessions s ON s.id = i.session_id
      WHERE s.date = ? AND (i.done = 1 OR i.rounds_done > 0)`,
    date,
  )!.n;
}

/** Reverse a lock-in when nothing has been done yet; false (and no change) once something has. */
export function unlockHiitDay(date: string): boolean {
  const session = getHiitSession(date);
  if (!session?.templateId) return true;
  if (doneHiitCount(date) > 0) return false;
  db.withTransactionSync(() => unlockIfNothingDone(session.id));
  notify();
  return true;
}

/** Removing it from the day removes it from the routine it came from too. */
export function removeHiitItem(id: number) {
  db.withTransactionSync(() => {
    const row = db.getFirstSync<{ session_id: number; template_item_id: number | null }>(
      'SELECT session_id, template_item_id FROM hiit_items WHERE id = ?',
      id,
    );
    db.runSync('DELETE FROM hiit_items WHERE id = ?', id);
    if (row?.template_item_id) {
      const t = db.getFirstSync<{ template_id: number }>('SELECT template_id FROM hiit_template_items WHERE id = ?', row.template_item_id);
      db.runSync('DELETE FROM hiit_template_items WHERE id = ?', row.template_item_id);
      if (t) renumber('hiit_template_items', 'position', 'template_id = ?', [t.template_id]);
    }
    if (row) {
      renumber('hiit_items', 'position', 'session_id = ?', [row.session_id]);
      const remaining = db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM hiit_items WHERE session_id = ?', row.session_id)!.n;
      if (remaining === 0) db.runSync('DELETE FROM hiit_sessions WHERE id = ?', row.session_id);
    }
  });
  notify();
}
