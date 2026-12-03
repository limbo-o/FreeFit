import type { Category } from './categories';

/** Rough training class of a lift: drives the auto-progression defaults. */
export type ExerciseKind = 'bodyweight' | 'heavy' | 'compound' | 'machine' | 'light-isolation' | 'trunk' | 'isolation';

export type ExerciseProfile = {
  kind: ExerciseKind;
  repMin: number;
  repMax: number;
  /** Default kg step. */
  increment: number;
};

type Rule = { kind: ExerciseKind; test: RegExp; repMin: number; repMax: number; increment: number };

/**
 * Ordered, first match wins: specific names (leg extension, lateral raise, Romanian deadlift)
 * must come before the generic words they contain (extension, raise, deadlift).
 */
const RULES: Rule[] = [
  { kind: 'bodyweight', test: /\b(dips?|pull[\s-]?ups?|chin[\s-]?ups?|push[\s-]?ups?|inverted rows?|muscle[\s-]?ups?)\b/i, repMin: 8, repMax: 15, increment: 2.5 },
  // Machine / cable work named after a body part comes first so "leg extension" isn't an "extension" and "calf shrug" isn't a calf raise.
  { kind: 'machine', test: /\b(shrugs?|leg press|leg extensions?|leg curls?|hamstring curls?|pushdowns?|cable curls?|back extensions?|back raises?|tib(ialis)?( bar)?|pec deck|hip abduct\w*|hip adduct\w*)\b/i, repMin: 10, repMax: 15, increment: 2.5 },
  { kind: 'trunk', test: /\b(calf|calves|crunch(es)?|sit[\s-]?ups?|leg raises?|knee raises?|abs?|ab[\s-]?wheel|vacuums?|hanging)\b/i, repMin: 12, repMax: 20, increment: 1.25 },
  { kind: 'light-isolation', test: /\b(lateral|rear delt|fly|flye|flyes|face pulls?|pull[\s-]?aparts?|y[\s-]?raises?|reverse fly)\b/i, repMin: 10, repMax: 20, increment: 1.25 },
  // Curls/extensions before compounds so "Incline Dumbbell Curl" isn't an incline press.
  { kind: 'isolation', test: /\b(curls?|extensions?|kickbacks?|skull ?crushers?)\b/i, repMin: 8, repMax: 12, increment: 1.25 },
  // Secondary compounds that contain a heavy keyword ("split squat", "Romanian deadlift").
  { kind: 'compound', test: /\b(split squat|bulgarian|romanian|rdl|stiff[\s-]?leg)/i, repMin: 8, repMax: 12, increment: 2.5 },
  { kind: 'heavy', test: /\b(squat|deadlift|bench|overhead press|shoulder press|military|hack)\b/i, repMin: 6, repMax: 10, increment: 2.5 },
  { kind: 'compound', test: /\b(rows?|pull[\s-]?downs?|chest press|incline|press|hip thrusts?|lunges?|good ?mornings?|cleans?)\b/i, repMin: 8, repMax: 12, increment: 2.5 },
  { kind: 'isolation', test: /\b(raises?)\b/i, repMin: 8, repMax: 12, increment: 1.25 },
];

const BY_CATEGORY: Record<string, ExerciseProfile> = {
  Legs: { kind: 'machine', repMin: 10, repMax: 15, increment: 2.5 },
  Abs: { kind: 'trunk', repMin: 12, repMax: 20, increment: 1.25 },
  Shoulders: { kind: 'isolation', repMin: 10, repMax: 15, increment: 1.25 },
  Back: { kind: 'compound', repMin: 8, repMax: 12, increment: 2.5 },
  Chest: { kind: 'compound', repMin: 8, repMax: 12, increment: 2.5 },
  Biceps: { kind: 'isolation', repMin: 8, repMax: 12, increment: 1.25 },
  Triceps: { kind: 'isolation', repMin: 8, repMax: 12, increment: 1.25 },
  Cardio: { kind: 'isolation', repMin: 8, repMax: 12, increment: 1.25 },
};

/** Classify an exercise by name (first matching rule wins), falling back to its category. */
export function inferProfile(name: string, category: Category): ExerciseProfile {
  for (const r of RULES) {
    if (r.test.test(name)) return { kind: r.kind, repMin: r.repMin, repMax: r.repMax, increment: r.increment };
  }
  return { ...(BY_CATEGORY[category] ?? BY_CATEGORY.Back) };
}

/**
 * Fit the inferred range around what the user is already doing so switching to auto never
 * triggers a surprise: the top of the range covers their highest current target, and the bottom
 * follows it up so a weight step lands a sensible number of reps lower (never more than the
 * profile's span).
 */
export function anchorRange(profile: Pick<ExerciseProfile, 'repMin' | 'repMax'>, currentReps: number[]): { repMin: number; repMax: number } {
  const span = profile.repMax - profile.repMin;
  const highest = currentReps.length ? Math.max(...currentReps) : profile.repMax;
  const repMax = Math.max(profile.repMax, highest);
  const repMin = Math.max(1, Math.max(profile.repMin, repMax - span));
  return { repMin, repMax };
}

export const INCREMENT_OPTIONS = [1, 1.25, 2, 2.5, 5];
