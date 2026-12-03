/**
 * The shape of the setup flow: which questions get asked, in what order, given what the user has
 * said so far. Kept pure and away from the screen so the branching can be unit-tested: it is the
 * part most likely to go subtly wrong when a mode is added or a question moves.
 */

export type Mode = 'workout' | 'stretch' | 'hiit';

/** Build a plan from answers, or be shown how to write one by hand. */
export type Path = 'generate' | 'own';

export type StepId =
  | 'modes'
  | 'workout.path'
  | 'workout.about'
  | 'workout.schedule'
  | 'workout.equipment'
  | 'workout.goal'
  | 'workout.own'
  | 'stretch.path'
  | 'stretch.schedule'
  | 'stretch.focus'
  | 'stretch.own'
  | 'hiit.path'
  | 'hiit.schedule'
  | 'hiit.gear'
  | 'hiit.own'
  | 'review';

/** Tabs are always set up in the order they appear in the app, so the flow matches the UI. */
export const MODE_ORDER: Mode[] = ['workout', 'stretch', 'hiit'];

const GENERATE_STEPS: Record<Mode, StepId[]> = {
  workout: ['workout.about', 'workout.schedule', 'workout.equipment', 'workout.goal'],
  stretch: ['stretch.schedule', 'stretch.focus'],
  hiit: ['hiit.schedule', 'hiit.gear'],
};

const OWN_STEP: Record<Mode, StepId> = {
  workout: 'workout.own',
  stretch: 'stretch.own',
  hiit: 'hiit.own',
};

const PATH_STEP: Record<Mode, StepId> = {
  workout: 'workout.path',
  stretch: 'stretch.path',
  hiit: 'hiit.path',
};

/**
 * Every step the flow will visit. The questionnaire for a mode only appears once its path has
 * been chosen, so the progress bar grows as the user commits rather than promising questions
 * that may never be asked.
 */
export function stepsFor(modes: Mode[], paths: Partial<Record<Mode, Path>>): StepId[] {
  const chosen = MODE_ORDER.filter((m) => modes.includes(m));
  const steps: StepId[] = ['modes'];
  for (const mode of chosen) {
    steps.push(PATH_STEP[mode]);
    const path = paths[mode];
    if (path === 'generate') steps.push(...GENERATE_STEPS[mode]);
    else if (path === 'own') steps.push(OWN_STEP[mode]);
  }
  if (chosen.length > 0) steps.push('review');
  return steps;
}

/** Which mode a step belongs to, for the little heading above each question. */
export function modeOf(step: StepId): Mode | null {
  const prefix = step.split('.')[0];
  return MODE_ORDER.includes(prefix as Mode) ? (prefix as Mode) : null;
}

export const MODE_LABELS: Record<Mode, string> = {
  workout: 'Strength',
  stretch: 'Stretching',
  hiit: 'Cardio',
};
