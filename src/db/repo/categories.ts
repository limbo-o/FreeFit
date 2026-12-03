import { db } from '..';
import { notify } from '../live';

/** Which catalogue a category belongs to. */
export type CategoryKind = 'exercise' | 'stretch' | 'hiit';

export type CategoryRow = { id: number; kind: CategoryKind; name: string; color: string; position: number };

/** Colours offered when adding a category. */
export const CATEGORY_PALETTE = ['#FF3B30', '#FF6B35', '#FF9F0A', '#FFD60A', '#34C759', '#30D158', '#40C8C8', '#64D2FF', '#0A84FF', '#5E5CE6', '#BF5AF2', '#FF375F', '#AC8E68', '#8E8E93'];

const FALLBACK_COLOR = '#8E8E93';

/** Name → colour per kind, rebuilt after any write (lookups happen per rendered dot). */
const colorCache = new Map<CategoryKind, Record<string, string>>();

export function listCategories(kind: CategoryKind): CategoryRow[] {
  return db.getAllSync<CategoryRow>('SELECT id, kind, name, color, position FROM categories WHERE kind = ? ORDER BY position, name COLLATE NOCASE', kind);
}

export function colorFor(kind: CategoryKind, name: string): string {
  let map = colorCache.get(kind);
  if (!map) {
    map = Object.fromEntries(listCategories(kind).map((c) => [c.name.toLowerCase(), c.color]));
    colorCache.set(kind, map);
  }
  return map[name.toLowerCase()] ?? FALLBACK_COLOR;
}

export function hasCategory(kind: CategoryKind, name: string): boolean {
  return !!db.getFirstSync('SELECT 1 FROM categories WHERE kind = ? AND name = ? COLLATE NOCASE', kind, name.trim());
}

/** Adds a category at the end of its kind's list; returns its id (or the existing one's on a name clash). */
export function createCategory(kind: CategoryKind, name: string, color: string): number {
  const existing = db.getFirstSync<{ id: number }>('SELECT id FROM categories WHERE kind = ? AND name = ? COLLATE NOCASE', kind, name.trim());
  if (existing) return existing.id;
  const next = db.getFirstSync<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM categories WHERE kind = ?', kind)!.n;
  const res = db.runSync('INSERT INTO categories (kind, name, color, position) VALUES (?, ?, ?, ?)', kind, name.trim(), color, next);
  colorCache.delete(kind);
  notify();
  return Number(res.lastInsertRowId);
}
