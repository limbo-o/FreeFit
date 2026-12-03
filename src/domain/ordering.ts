/**
 * How a day's exercises are grouped and ordered. Pure helpers, unit-tested (`npm test`).
 *
 * Supersets: exercises that share a `supersetGroup` are done back to back, with a shorter rest,
 * so the screens draw them inside one bracket and ticks inside one start the superset rest.
 *
 * Which rest a tick starts also depends on whether it finished the exercise (or superset): the
 * last set is followed by the walk to the next exercise, which needs less rest.
 *
 * Auto order: a template can rotate its starting point by one unit every run, so the same
 * exercise isn't always the one you reach when you're tired.
 */

export type SupersetUnit<T> = { group: number | null; items: T[] };

/** Split an ordered list into units: each run of neighbours sharing a superset group, or a single exercise. */
export function groupBySuperset<T extends { supersetGroup: number | null }>(list: T[]): SupersetUnit<T>[] {
  const units: SupersetUnit<T>[] = [];
  for (const item of list) {
    const last = units[units.length - 1];
    if (item.supersetGroup !== null && last && last.group === item.supersetGroup) last.items.push(item);
    else units.push({ group: item.supersetGroup, items: [item] });
  }
  return units;
}

export type RestKind = 'rest' | 'superset' | 'final';

type Tickable = { id: number; supersetGroup: number | null; sets: { done: boolean }[] };

/**
 * Which rest the tick on `exerciseId` starts, given the day as it stands *after* the tick:
 * - `final` when that tick finished the whole unit (every set of the exercise, or of every
 *   exercise in its superset): next up is a different exercise;
 * - `superset` for any other tick inside a superset, where you go straight to the partner;
 * - `rest` otherwise.
 */
export function restKindFor(list: Tickable[], exerciseId: number): RestKind {
  const me = list.find((e) => e.id === exerciseId);
  if (!me) return 'rest';
  const unit = me.supersetGroup === null ? [me] : list.filter((e) => e.supersetGroup === me.supersetGroup);
  const complete = unit.every((e) => e.sets.length > 0 && e.sets.every((s) => s.done));
  if (complete) return 'final';
  return unit.length > 1 ? 'superset' : 'rest';
}

/**
 * Rotate the list's start by one unit per run; supersets move as one unit. `runs` is how many
 * times the template has been locked in so far: deriving the offset from history (rather than
 * storing it) means un-locking a day rotates back by itself.
 */
export function rotateForRun<T extends { supersetGroup: number | null }>(list: T[], runs: number): T[] {
  const units = groupBySuperset(list);
  if (units.length < 2) return list;
  const k = ((runs % units.length) + units.length) % units.length;
  return [...units.slice(k), ...units.slice(0, k)].flatMap((u) => u.items);
}
