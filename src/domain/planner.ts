/**
 * Turns the answers from onboarding into templates and routines.
 *
 * Deliberately an algorithm rather than an AI call: a model would need a network round trip and
 * an API key, and the app's whole pitch is that it costs nothing and phones nobody. Everything
 * here is pure (it takes the profile and the catalogue it may pick from and hands back a plan),
 * so it unit-tests with `npm test` and the database writing stays in `db/repo/plans.ts`.
 *
 * It is one file on purpose: the test runner strips types rather than compiling, and it cannot
 * follow extensionless imports between `.ts` files.
 */

/* ------------------------------------------------------------------ shared */

export type Mode = 'workout' | 'stretch' | 'hiit';
export type Experience = 'beginner' | 'returning' | 'intermediate' | 'advanced';
export type Goal = 'strength' | 'muscle' | 'general';

/** The kit an exercise needs. What the user ticks is matched against this. */
export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bar' | 'bands' | 'bodyweight' | 'cardio';

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Barbell & plates',
  dumbbell: 'Dumbbells',
  machine: 'Machines',
  cable: 'Cables',
  bar: 'Pull-up / dip bar',
  bands: 'Resistance bands',
  bodyweight: 'Just my bodyweight',
  cardio: 'Cardio machines',
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Which kit a movement needs, read off its name: the same trick the progression engine uses to
 * guess a rep range. First match wins, so the list runs from most specific to least.
 */
const EQUIPMENT_WORDS: [RegExp, Equipment][] = [
  [/rowing machine|cycling|running|treadmill|elliptical|assault bike|ski erg|stair/i, 'cardio'],
  [/\bband\b|banded/i, 'bands'],
  // A bench dip needs a chair, not a dip station: it must not be filtered out with the bar work.
  [/bench dip|chair dip/i, 'bodyweight'],
  [/cable|pulldown|pushdown|face pull/i, 'cable'],
  // A standing calf raise needs a step; a seated one needs the machine.
  [/machine|leg press|hack squat|leg extension|leg curl|t-bar|smith|seated calf/i, 'machine'],
  [/barbell|deadlift|overhead press|skullcrusher|preacher|tib bar|landmine|hip thrust|^squat/i, 'barbell'],
  [/dumbbell|hammer curl|arnold|lateral raise|rear delt|goblet|kettlebell|farmer/i, 'dumbbell'],
  [/pull[- ]?up|chin[- ]?up|hanging|\bdip/i, 'bar'],
];

export function equipmentFor(name: string): Equipment {
  for (const [re, kit] of EQUIPMENT_WORDS) if (re.test(name)) return kit;
  return 'bodyweight';
}

/** Bodyweight is always available: ticking nothing still leaves you a workout. */
export function canDo(name: string, owned: Equipment[]): boolean {
  const kit = equipmentFor(name);
  return kit === 'bodyweight' || owned.includes(kit);
}

export type Role = 'compound' | 'isolation';

const COMPOUND = /squat|deadlift|press|row|pulldown|pull[- ]?up|chin[- ]?up|\bdip|lunge|thruster|clean|push[- ]?up|step[- ]?up/i;

export function roleFor(name: string): Role {
  return COMPOUND.test(name) ? 'compound' : 'isolation';
}

/** Legs split further, so a session doesn't end up as two kinds of squat and nothing else. */
export type Pattern = 'squat' | 'hinge' | 'calf' | 'other';

export function patternFor(name: string): Pattern {
  if (/calf|tib bar/i.test(name)) return 'calf';
  if (/romanian|deadlift|leg curl|good morning|hip thrust|glute bridge|nordic/i.test(name)) return 'hinge';
  if (/squat|leg press|lunge|step[- ]?up|leg extension|split squat/i.test(name)) return 'squat';
  return 'other';
}

/* ------------------------------------------------------------------ workout */

/** `measure` 'time' means the exercise is held for a time (a plank), not counted. */
export type CatalogueExercise = { name: string; category: string; measure?: 'reps' | 'time' };

export type PlanExercise = {
  name: string;
  category: string;
  sets: number;
  reps: number;
  weightKg: number;
  repMin: number;
  repMax: number;
  increment: number;
  /** Held for `reps` seconds rather than counted: no rep range, no progression. */
  timed?: boolean;
};

export type PlanTemplate = { name: string; exercises: PlanExercise[] };

export type WorkoutProfile = {
  heightCm: number | null;
  weightKg: number | null;
  experience: Experience;
  daysPerWeek: number;
  sessionMinutes: number;
  equipment: Equipment[];
  goal: Goal;
  /** Categories to give an extra slot to, e.g. ['Back', 'Shoulders']. */
  focus: string[];
};

type Slot = { category: string; role?: Role; pattern?: Pattern };

const PUSH: Slot[] = [
  { category: 'Chest', role: 'compound' },
  { category: 'Shoulders', role: 'compound' },
  { category: 'Chest', role: 'isolation' },
  { category: 'Triceps' },
  { category: 'Shoulders', role: 'isolation' },
  { category: 'Triceps' },
  { category: 'Abs' },
  { category: 'Chest' },
];
const PULL: Slot[] = [
  { category: 'Back', role: 'compound' },
  { category: 'Back', role: 'compound' },
  { category: 'Back', role: 'isolation' },
  { category: 'Biceps' },
  { category: 'Shoulders', role: 'isolation' },
  { category: 'Biceps' },
  { category: 'Abs' },
  { category: 'Back' },
];
const LEGS: Slot[] = [
  { category: 'Legs', role: 'compound', pattern: 'squat' },
  { category: 'Legs', role: 'compound', pattern: 'hinge' },
  { category: 'Legs', role: 'isolation', pattern: 'squat' },
  { category: 'Legs', role: 'isolation', pattern: 'hinge' },
  { category: 'Legs', pattern: 'calf' },
  { category: 'Abs' },
  { category: 'Legs' },
  { category: 'Abs' },
];
// On an upper day the back work is rows and pull-ups: a deadlift there lands a heavy hinge the
// day before or after the lower day's own.
const UPPER: Slot[] = [
  { category: 'Chest', role: 'compound' },
  { category: 'Back', role: 'compound', pattern: 'other' },
  { category: 'Shoulders', role: 'compound' },
  { category: 'Back', role: 'isolation' },
  { category: 'Biceps' },
  { category: 'Triceps' },
  { category: 'Shoulders', role: 'isolation' },
  { category: 'Abs' },
];
/**
 * The second upper day of a four-day week. Upper A leads with the press, this one with the pull,
 * so across the week both get a first-slot session. (It used to reuse PUSH, which left a
 * four-day plan with one back session to two chest ones.)
 */
const UPPER_B: Slot[] = [
  { category: 'Back', role: 'compound', pattern: 'other' },
  { category: 'Chest', role: 'compound' },
  { category: 'Back', role: 'compound', pattern: 'other' },
  { category: 'Shoulders', role: 'isolation' },
  { category: 'Triceps' },
  { category: 'Biceps' },
  { category: 'Chest', role: 'isolation' },
  { category: 'Abs' },
];
const FULL: Slot[] = [
  { category: 'Legs', role: 'compound', pattern: 'squat' },
  { category: 'Chest', role: 'compound' },
  { category: 'Back', role: 'compound', pattern: 'other' },
  { category: 'Legs', role: 'compound', pattern: 'hinge' },
  { category: 'Shoulders' },
  { category: 'Biceps' },
  { category: 'Triceps' },
  { category: 'Abs' },
];

/** The other full-body day of a two-day week: hinge first where A squats first. */
const FULL_B: Slot[] = [
  { category: 'Legs', role: 'compound', pattern: 'hinge' },
  { category: 'Back', role: 'compound', pattern: 'other' },
  { category: 'Shoulders', role: 'compound' },
  { category: 'Legs', role: 'compound', pattern: 'squat' },
  { category: 'Chest' },
  { category: 'Triceps' },
  { category: 'Biceps' },
  { category: 'Abs' },
];

/** Which sessions the week is cut into. More days means a narrower focus per session. */
export function splitFor(daysPerWeek: number): { name: string; slots: Slot[] }[] {
  const d = clamp(Math.round(daysPerWeek), 1, 6);
  if (d <= 1) return [{ name: 'Full Body', slots: FULL }];
  if (d === 2) {
    return [
      { name: 'Full Body A', slots: FULL },
      { name: 'Full Body B', slots: FULL_B },
    ];
  }
  if (d === 3) {
    return [
      { name: 'Push', slots: PUSH },
      { name: 'Pull', slots: PULL },
      { name: 'Legs', slots: LEGS },
    ];
  }
  if (d === 4) {
    return [
      { name: 'Upper A', slots: UPPER },
      { name: 'Lower A', slots: LEGS },
      { name: 'Upper B', slots: UPPER_B },
      { name: 'Lower B', slots: LEGS },
    ];
  }
  if (d === 5) {
    return [
      { name: 'Push', slots: PUSH },
      { name: 'Pull', slots: PULL },
      { name: 'Legs', slots: LEGS },
      { name: 'Upper', slots: UPPER },
      { name: 'Lower', slots: LEGS },
    ];
  }
  return [
    { name: 'Push A', slots: PUSH },
    { name: 'Pull A', slots: PULL },
    { name: 'Legs A', slots: LEGS },
    { name: 'Push B', slots: PUSH },
    { name: 'Pull B', slots: PULL },
    { name: 'Legs B', slots: LEGS },
  ];
}

/**
 * A name for the block a generated plan arrives as, read off the split itself so the two can
 * never drift apart. Long splits collapse to "5-day split" rather than listing every session.
 */
export function splitLabel(daysPerWeek: number): string {
  const parts = [...new Set(splitFor(daysPerWeek).map((s) => s.name.replace(/ [AB]$/, '')))];
  const days = clamp(Math.round(daysPerWeek), 1, 6);
  return parts.length > 3 ? `${days}-day split` : `${days}-day ${parts.join(' / ')}`;
}

/** Roughly seven minutes an exercise once warm-up and rest are counted. */
export function exerciseCountFor(sessionMinutes: number): number {
  return clamp(Math.round((sessionMinutes - 10) / 7), 3, 8);
}

const REP_RANGES: Record<Goal, Record<Role, [number, number]>> = {
  strength: { compound: [4, 6], isolation: [8, 12] },
  muscle: { compound: [6, 10], isolation: [10, 15] },
  general: { compound: [8, 12], isolation: [10, 15] },
};

/**
 * Work that starts at 0 kg can't be made heavy, only longer, so a strength range would leave it
 * far too easy: four bodyweight squats is a warm-up. Bar work (pull-ups, dips) is hard enough to
 * keep a lower range; everything else on bodyweight gets a high one.
 */
const BAR_REPS: Record<Goal, [number, number]> = { strength: [5, 8], muscle: [6, 12], general: [8, 12] };
const BODYWEIGHT_REPS: [number, number] = [12, 20];
/** Bodyweight moves that are hard at any level: twelve Nordic curls is beyond most lifters. */
const HARD_BODYWEIGHT = /nordic|ab[- ]?wheel|pike push|pistol|handstand|dragon flag/i;
const HARD_REPS: [number, number] = [4, 8];

export function repRangeFor(name: string, goal: Goal, weightKg: number): [number, number] {
  if (weightKg === 0) {
    const kit = equipmentFor(name);
    if (HARD_BODYWEIGHT.test(name)) return HARD_REPS;
    if (kit === 'bar') return BAR_REPS[goal];
    if (kit === 'bodyweight' || kit === 'bands') return BODYWEIGHT_REPS;
  }
  return REP_RANGES[goal][roleFor(name)];
}

const EXPERIENCE_FACTOR: Record<Experience, number> = {
  beginner: 1,
  returning: 1.15,
  intermediate: 1.4,
  advanced: 1.7,
};

/**
 * A conservative first guess at a working weight, as a share of bodyweight. It is meant to be
 * too light rather than too heavy: the overload engine adds weight from the first session, so
 * starting under is a week's inconvenience and starting over is an injury.
 */
const START_SHARE: [RegExp, number][] = [
  [/leg press/i, 0.8],
  [/hack squat/i, 0.4],
  [/front squat/i, 0.3],
  [/squat/i, 0.4],
  [/hip thrust/i, 0.4],
  [/romanian deadlift/i, 0.35],
  [/deadlift/i, 0.5],
  [/dumbbell bench|dumbbell press|arnold/i, 0.12],
  [/bench press/i, 0.3],
  [/overhead press|shoulder press/i, 0.2],
  [/pulldown/i, 0.3],
  [/upright row/i, 0.1],
  [/row/i, 0.28],
  [/leg curl|leg extension/i, 0.2],
  [/tib bar/i, 0.06],
  [/calf|shrug/i, 0.25],
  [/curl|raise|fly|pushdown|extension|kickback|crunch|face pull|delt/i, 0.07],
];

/** A loaded movement the table above doesn't know still needs a weight: price it as an isolation. */
const FALLBACK_SHARE = 0.07;

const roundToStep = (kg: number) => (kg >= 20 ? Math.round(kg / 2.5) * 2.5 : Math.round(kg / 1.25) * 1.25);

export function startingWeight(name: string, bodyweightKg: number | null, experience: Experience): number {
  const kit = equipmentFor(name);
  // Bodyweight and bar work carry you, so they start at zero and progress on reps.
  if (kit === 'bodyweight' || kit === 'bar' || kit === 'cardio' || kit === 'bands') return 0;
  const share = START_SHARE.find(([re]) => re.test(name))?.[1] ?? FALLBACK_SHARE;
  const body = bodyweightKg && bodyweightKg > 0 ? bodyweightKg : 70;
  // A dumbbell number is what goes in ONE hand, so a share written for a barbell lift would be
  // roughly double what anyone could hold. Cap it rather than writing a rule per variation.
  const perHand = kit === 'dumbbell' ? Math.min(share, 0.15) : share;
  return Math.max(2.5, roundToStep(body * perHand * EXPERIENCE_FACTOR[experience]));
}

const incrementFor = (name: string, role: Role) => (role === 'compound' ? 2.5 : 1.25);

/** How long a hold starts at: long enough to work, short enough to finish with good form. */
const HOLD_SECONDS: Record<Experience, number> = { beginner: 30, returning: 30, intermediate: 45, advanced: 60 };

/**
 * Pick the best exercise for a slot.
 *
 * `exclude` is a hard filter (never the same movement twice in one session). `used`: everything
 * the week has already called for: is only a small penalty: variety is worth having, but not at
 * the price of putting a squat in the hinge slot because the leg curl was used on Monday.
 */
const NOVELTY = 0.5;

/**
 * Movements that are variations of one another. Two from the same family in one session (a
 * dumbbell row and a single-arm dumbbell row) is the same work twice, so the second costs a
 * point: enough to break a tie, never enough to beat the slot's role or pattern. Where every
 * candidate shares a family (curls for a second biceps slot) they all pay it and nothing changes.
 */
const FAMILIES: RegExp[] = [
  // An upright row is a shoulder raise, not a row: it is matched first so it isn't taken for one.
  /upright row/i,
  /\brow\b/i,
  /pull[- ]?up|chin[- ]?up|pulldown/i,
  /deadlift/i,
  /lunge|step[- ]?up|split squat/i,
  /squat/i,
  /bench press|push[- ]?up/i,
  /overhead press|shoulder press|arnold/i,
];
export const familyOf = (name: string): number => FAMILIES.findIndex((re) => re.test(name));
const SAME_FAMILY = 1;
const MAIN_LIFT_KIT: Partial<Record<Equipment, number>> = { barbell: 0.3, dumbbell: 0.2, machine: 0.1 };

function pickForSlot(
  slot: Slot,
  pool: CatalogueExercise[],
  exclude: Set<string>,
  used: Set<string>,
  offset: number,
): CatalogueExercise | null {
  const families = new Set([...exclude].map(familyOf).filter((f) => f >= 0));
  const fit = (e: CatalogueExercise) => {
    if (e.category !== slot.category) return -1;
    let s = 1;
    if (slot.role) s += roleFor(e.name) === slot.role ? 4 : -2;
    if (slot.pattern) s += patternFor(e.name) === slot.pattern ? 4 : -3;
    // A compound movement should be one that can be loaded: with a barbell in the room, a
    // bodyweight squat is a poor stand-in for a squat. Strongest in a main-lift slot; in an
    // accessory slot it stays under NOVELTY, so an unused lunge still beats a second barbell
    // squat. Either way bodyweight fills the slot when it is all there is.
    if (roleFor(e.name) === 'compound' && equipmentFor(e.name) === 'bodyweight') s -= slot.role === 'compound' ? 1 : 0.25;
    // Among main lifts that fit equally, lead with the ones that load best. Without this the
    // tie fell to alphabetical order, and a full gym's push day opened on dips with no bench
    // press in it at all. Kept under NOVELTY so the week still rotates.
    if (slot.role === 'compound') s += MAIN_LIFT_KIT[equipmentFor(e.name)] ?? 0;
    if (families.has(familyOf(e.name))) s -= SAME_FAMILY;
    return s;
  };
  const candidates = pool
    .map((e, i) => ({ e, i, fit: fit(e) }))
    .filter((c) => c.fit >= 0 && !exclude.has(c.e.name))
    .map((c) => ({ ...c, s: c.fit - (used.has(c.e.name) ? NOVELTY : 0) }))
    .sort((a, b) => b.s - a.s || a.i - b.i);
  if (candidates.length === 0) return null;
  // Rotate the starting point per template so two sessions of the same shape aren't identical.
  const best = candidates.filter((c) => c.s === candidates[0].s);
  return best[offset % best.length].e;
}

export function generateWorkoutPlan(profile: WorkoutProfile, catalogue: CatalogueExercise[]): PlanTemplate[] {
  const pool = catalogue.filter((e) => e.category !== 'Cardio' && canDo(e.name, profile.equipment));
  const split = splitFor(profile.daysPerWeek);
  const count = exerciseCountFor(profile.sessionMinutes);
  const sets = profile.experience === 'advanced' ? 4 : 3;
  const used = new Set<string>();

  return split.map(({ name, slots }, index) => {
    // A focused category is promoted so it survives the exercise-count cut, but only against
    // slots of its own kind. Pulling an isolation above the session's compounds is bad training,
    // not a favour. Sort is stable, so everything else keeps the order the split was written in.
    const rank = (slot: Slot) => (slot.role === 'compound' ? 0 : 1);
    const focused = (slot: Slot) => Number(profile.focus.includes(slot.category));
    const ordered = [...slots].sort((a, b) => rank(a) - rank(b) || focused(b) - focused(a));
    const perTemplate = new Set<string>();
    const exercises: PlanExercise[] = [];
    for (const slot of ordered) {
      if (exercises.length >= count) break;
      const pick = pickForSlot(slot, pool, perTemplate, used, index);
      if (!pick) continue;
      perTemplate.add(pick.name);
      used.add(pick.name);
      if (pick.measure === 'time') {
        const seconds = HOLD_SECONDS[profile.experience];
        exercises.push({
          name: pick.name,
          category: pick.category,
          sets: Math.max(2, sets - 1),
          reps: seconds,
          weightKg: 0,
          repMin: seconds,
          repMax: seconds,
          increment: 0,
          timed: true,
        });
        continue;
      }
      const role = roleFor(pick.name);
      const weightKg = startingWeight(pick.name, profile.weightKg, profile.experience);
      const [repMin, repMax] = repRangeFor(pick.name, profile.goal, weightKg);
      exercises.push({
        name: pick.name,
        category: pick.category,
        sets: role === 'compound' ? sets : Math.max(2, sets - 1),
        reps: repMin,
        weightKg,
        repMin,
        repMax,
        increment: incrementFor(pick.name, role),
      });
    }
    // A loose slot (any Legs) can come back with a compound; it still belongs before the
    // isolation work, not after the abs. Stable, so the compounds keep their own order.
    exercises.sort((a, b) => Number(roleFor(a.name) !== 'compound') - Number(roleFor(b.name) !== 'compound'));
    return { name, exercises };
  });
}

/* ------------------------------------------------------------------ stretch */

export type CatalogueStretch = { name: string; area: string; twoSided: boolean; defaultSeconds: number; defaultReps: number };

export type PlanRoutineItem = { name: string; seconds: number };
export type PlanRoutine = { name: string; items: PlanRoutineItem[] };

export type StretchProfile = {
  daysPerWeek: number;
  sessionMinutes: number;
  /** Body parts to hit every session. */
  focus: string[];
  /** Body parts to leave out. */
  avoid: string[];
};

/** How long one routine item takes: a default hold is per side, so two-sided ones cost double. */
export const stretchSeconds = (s: CatalogueStretch) => (s.twoSided ? s.defaultSeconds * 2 : s.defaultSeconds);

/** Stretching every day is fine, but four distinct routines is enough variety for any week. */
export const stretchRoutineCount = (daysPerWeek: number) => clamp(Math.round(daysPerWeek), 1, 4);

export function generateStretchPlan(profile: StretchProfile, catalogue: CatalogueStretch[]): PlanRoutine[] {
  const pool = catalogue.filter((s) => !profile.avoid.includes(s.area));
  if (pool.length === 0) return [];
  const routines = stretchRoutineCount(profile.daysPerWeek);
  const budget = Math.max(120, Math.round(profile.sessionMinutes * 60));

  const areas = [...new Set(pool.map((s) => s.area))];
  const focus = areas.filter((a) => profile.focus.includes(a));
  const rest = areas.filter((a) => !profile.focus.includes(a));
  const used = new Set<string>();

  return Array.from({ length: routines }, (_, index) => {
    // Focus areas open every session; the rest are dealt round-robin so the week covers the body.
    const order = [...focus, ...rest.filter((_, i) => i % routines === index), ...rest];
    const items: PlanRoutineItem[] = [];
    let total = 0;
    const take = (onlyUnused: boolean) => {
      for (const area of order) {
        if (total >= budget) return;
        const pick = pool.find((s) => s.area === area && !items.some((i) => i.name === s.name) && (!onlyUnused || !used.has(s.name)));
        if (!pick) continue;
        const seconds = stretchSeconds(pick);
        if (total + seconds > budget && items.length > 0) continue;
        items.push({ name: pick.name, seconds });
        used.add(pick.name);
        total += seconds;
      }
    };
    // Two passes: fresh stretches first, then repeats are allowed to fill the remaining time.
    take(true);
    take(false);
    return { name: routines === 1 ? 'Stretch' : `Day ${index + 1}`, items };
  });
}

/* ------------------------------------------------------------------ HIIT */

export type HiitKind = 'interval' | 'steady';
export type CatalogueHiit = { name: string; category: string; kind: HiitKind; workSeconds: number; restSeconds: number; rounds: number };

export type PlanBlock = { name: string; kind: HiitKind; workSeconds: number; restSeconds: number; rounds: number };
export type PlanHiitRoutine = { name: string; blocks: PlanBlock[] };

export type Intensity = 'easy' | 'moderate' | 'hard';

export type HiitProfile = {
  daysPerWeek: number;
  sessionMinutes: number;
  /** Catalogue groups the user can actually use: Machine, Bodyweight, Equipment, Outdoor. */
  groups: string[];
  intensity: Intensity;
};

/** Easier means longer recoveries, not shorter efforts. */
const REST_FACTOR: Record<Intensity, number> = { easy: 2, moderate: 1.25, hard: 0.75 };

export const hiitRoutineCount = (daysPerWeek: number) => clamp(Math.round(daysPerWeek), 1, 3);

export function generateHiitPlan(profile: HiitProfile, catalogue: CatalogueHiit[]): PlanHiitRoutine[] {
  const pool = catalogue.filter((e) => profile.groups.length === 0 || profile.groups.includes(e.category));
  const intervals = pool.filter((e) => e.kind === 'interval');
  const steady = pool.filter((e) => e.kind === 'steady');
  if (intervals.length === 0 && steady.length === 0) return [];

  const routines = hiitRoutineCount(profile.daysPerWeek);
  const totalSeconds = Math.max(300, Math.round(profile.sessionMinutes * 60));
  const warmUp = clamp(Math.round(totalSeconds * 0.15), 120, 300);
  const coolDown = clamp(Math.round(totalSeconds * 0.1), 120, 240);
  const working = Math.max(120, totalSeconds - warmUp - coolDown);
  // Long sessions get two different efforts; short ones stay as one block.
  const blockCount = working >= 900 && intervals.length > 1 ? 2 : 1;

  return Array.from({ length: routines }, (_, index) => {
    const pick = (list: CatalogueHiit[], offset: number) => (list.length === 0 ? null : list[(index * blockCount + offset) % list.length]);
    const opener = pick(steady, 0) ?? pick(intervals, 0);
    const blocks: PlanBlock[] = [];
    if (opener) blocks.push({ name: `${opener.name} · warm-up`, kind: 'steady', workSeconds: warmUp, restSeconds: 0, rounds: 1 });

    for (let b = 0; b < blockCount; b++) {
      const ex = pick(intervals, b) ?? pick(steady, b);
      if (!ex) break;
      const share = Math.floor(working / blockCount);
      if (ex.kind === 'steady') {
        blocks.push({ name: ex.name, kind: 'steady', workSeconds: share, restSeconds: 0, rounds: 1 });
        continue;
      }
      const work = ex.workSeconds;
      const rest = Math.max(10, Math.round(ex.restSeconds * REST_FACTOR[profile.intensity]));
      const rounds = clamp(Math.floor(share / (work + rest)), 3, 20);
      blocks.push({ name: ex.name, kind: 'interval', workSeconds: work, restSeconds: rest, rounds });
    }

    if (opener) blocks.push({ name: `${opener.name} · cool-down`, kind: 'steady', workSeconds: coolDown, restSeconds: 0, rounds: 1 });
    return { name: routines === 1 ? 'Conditioning' : `Session ${index + 1}`, blocks };
  });
}

/* ------------------------------------------------------------------ variety */

/**
 * Keeping a workout fresh without losing progress, the way a coach would: the session's main
 * lifts stay put so progressive overload keeps working, and every few workouts some of the
 * accessories rotate to a close variation that trains the same muscle from another angle (flat
 * press to incline, curl to hammer curl, pushdown to overhead extension). The new exercise must
 * share a primary muscle with the old one, use kit the user has, not already be in their plan,
 * and is preferred when they have done it before (its weight is known).
 */

/** What a movement is once its equipment is set aside: "Incline Dumbbell Press" is "incline press". */
export function angleOf(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(barbell|dumbbell|cable|machine|band|smith|flat|standing|seated|ez|single-arm|lying)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export type VarietyExercise = { name: string; category: string; measure?: 'reps' | 'time' };

export type VarietyContext = {
  /** Kit the user has; bodyweight is always available. */
  owned: Equipment[];
  /** Names that mustn't be picked: everything already in the plan. */
  exclude: Set<string>;
  /** Names the user has logged before (their weight is known). */
  known: Set<string>;
  /** The primary muscles of an exercise (`musclesFor` in the app). */
  primaryOf: (name: string, category: string) => string[];
  /** Rotates ties, so the same slot doesn't always swap to the same thing. */
  offset?: number;
};

/** Close variations of an exercise, best first. */
export function alternativesFor(current: VarietyExercise, catalogue: VarietyExercise[], ctx: VarietyContext): VarietyExercise[] {
  const role = roleFor(current.name);
  const pattern = patternFor(current.name);
  const angle = angleOf(current.name);
  const kit = equipmentFor(current.name);
  const primary = new Set(ctx.primaryOf(current.name, current.category));
  // Something loaded never becomes something that can't be: a pike push-up is no stand-in for
  // an overhead press. (Bodyweight work may still become loaded work.)
  const loaded = (k: Equipment) => k === 'barbell' || k === 'dumbbell' || k === 'machine' || k === 'cable';
  // A compound keeps its movement: a vertical press stays a vertical press, a row a row.
  const family = role === 'compound' ? familyOf(current.name) : -1;
  const scored = catalogue
    .filter(
      (e) =>
        e.name !== current.name &&
        !ctx.exclude.has(e.name) &&
        e.category === current.category &&
        (e.measure ?? 'reps') === (current.measure ?? 'reps') &&
        roleFor(e.name) === role &&
        (current.category !== 'Legs' || patternFor(e.name) === pattern) &&
        (!loaded(kit) || loaded(equipmentFor(e.name))) &&
        (family < 0 || familyOf(e.name) === family) &&
        canDo(e.name, ctx.owned),
    )
    .map((e, i) => {
      const theirs = ctx.primaryOf(e.name, e.category);
      const shared = theirs.filter((m) => primary.has(m)).length;
      // Must still train the muscle this slot is for.
      if (shared === 0) return { e, i, tier: -1, fine: 0 };
      // The tier decides: a new angle is the point, and a known weight is worth having. Within
      // a tier, a different muscle emphasis and the same equipment only break ties.
      const tier = (angleOf(e.name) !== angle ? 2 : 0) + (ctx.known.has(e.name) ? 1 : 0);
      const fine = (theirs.length !== primary.size || shared !== primary.size ? 0.3 : 0) + (equipmentFor(e.name) === kit ? 0.2 : 0);
      return { e, i, tier, fine };
    })
    .filter((c) => c.tier >= 0)
    .sort((a, b) => b.tier - a.tier || b.fine - a.fine || a.i - b.i);
  if (scored.length === 0) return [];
  // Rotate among the best tier, so a slot cycles through its variations over the months.
  const top = scored.filter((c) => c.tier === scored[0].tier);
  const k = (ctx.offset ?? 0) % top.length;
  return [...top.slice(k), ...top.slice(0, k), ...scored.slice(top.length)].map((c) => c.e);
}

/**
 * Which exercises of a session may rotate: everything but its first two compound lifts (the
 * main lifts) and anything pinned, and timed holds are left alone.
 */
export function rotatable<T extends VarietyExercise & { pinned?: boolean }>(ordered: T[]): T[] {
  const main = new Set(ordered.filter((e) => roleFor(e.name) === 'compound' && (e.measure ?? 'reps') === 'reps').slice(0, 2));
  return ordered.filter((e) => !main.has(e) && !e.pinned && (e.measure ?? 'reps') === 'reps');
}

/** At most this many exercises change in one session, so a workout still feels like itself. */
export const MAX_SWAPS_PER_SESSION = 2;

/**
 * Which exercises swap on a template's next run. Each has its own schedule: `every` runs (0 is
 * off) counted from `from`, the run count when it last changed or the setting was made. Counted
 * exercises only, the most overdue first (position breaks ties), and at most
 * `MAX_SWAPS_PER_SESSION`; any others that are due wait for the run after.
 */
export function dueForVariety<T extends { every: number; from: number; measure?: 'reps' | 'time' }>(slots: T[], runs: number, cap = MAX_SWAPS_PER_SESSION): T[] {
  const overdue = (s: T) => runs - s.from - s.every;
  return slots
    .filter((s) => s.every > 0 && (s.measure ?? 'reps') === 'reps' && overdue(s) >= 0)
    .sort((a, b) => overdue(b) - overdue(a))
    .slice(0, cap);
}

/** Workouts between swaps that can be chosen for an exercise; 0 is off. */
export const VARIETY_CHOICES = [0, 4, 6, 8] as const;
/** What a generated plan's accessories start with: six sessions of one exercise is about a mesocycle. */
export const DEFAULT_VARIETY = 6;

/**
 * A starting weight for the exercise swapped in: what was last lifted on it when there is
 * history, otherwise the old exercise's load carried across the change of kit (a dumbbell is
 * one hand's share of a barbell), erring light.
 */
export function swapWeight(from: { name: string; weight: number }, to: { name: string; lastWeight: number | null }, bodyKg: number | null): number {
  if (to.lastWeight != null) return to.lastWeight;
  const kitTo = equipmentFor(to.name);
  if (kitTo === 'bodyweight' || kitTo === 'bar' || kitTo === 'bands' || kitTo === 'cardio') return 0;
  if (from.weight <= 0) return startingWeight(to.name, bodyKg, 'returning');
  const kitFrom = equipmentFor(from.name);
  const ratio =
    kitFrom === kitTo
      ? 0.9
      : kitTo === 'dumbbell'
        ? 0.4
        : kitFrom === 'dumbbell'
          ? 1.6
          : 0.85;
  return Math.max(kitTo === 'dumbbell' ? 2 : 2.5, roundToStep(from.weight * ratio));
}
