/**
 * How an exercise is measured: counted in reps, or timed. Pure, unit-tested.
 *
 * A timed exercise keeps its number in the same column a counted one uses for reps, in seconds,
 * so ticking, beating a target and the red cross below one all work unchanged; only the way the
 * number is shown and stepped differs. Cardio is timed, and so are holds, which are done for a
 * length of time rather than a count.
 */

export type Measure = 'reps' | 'time';

const HOLDS = /\b(plank|wall sit|dead hang|hollow (body )?hold|l[\s-]?sit|isometric)\b/i;

/** The sensible default for an exercise that hasn't been told otherwise. */
export function measureFor(name: string, category: string): Measure {
  return category === 'Cardio' || HOLDS.test(name) ? 'time' : 'reps';
}

/** What a newly added timed exercise starts with: a session of cardio, or a few short holds. */
export function defaultTimed(category: string): { sets: number; seconds: number } {
  return category === 'Cardio' ? { sets: 1, seconds: 20 * 60 } : { sets: 3, seconds: 30 };
}

/** How far one tap of + or − moves a time: seconds for a hold, minutes for a run. */
export function timeStep(seconds: number): number {
  if (seconds < 60) return 5;
  if (seconds < 10 * 60) return 15;
  return 60;
}

/** Quick picks offered under a timed set's stepper. */
export function timePresets(seconds: number, category: string): number[] {
  return category === 'Cardio' || seconds >= 5 * 60 ? [10 * 60, 20 * 60, 30 * 60, 45 * 60] : [30, 45, 60, 90];
}
