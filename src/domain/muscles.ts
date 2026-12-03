/**
 * Which muscles an exercise works, read off its name.
 *
 * There is no bundle-able set of exercise animations: wger's are CC-BY-SA (per-entry attribution
 * and share-alike), free-exercise-db's image provenance is unclear, and the commercial APIs want
 * a key and a network round trip, which this app does not do. So instead of a picture of the
 * movement, every exercise gets a body map of what it trains, drawn from scratch by us.
 *
 * Reading it off the name rather than storing it per row means an exercise the user invents gets
 * one too, the same way rep ranges and equipment are already inferred. One file, no imports, so
 * the test runner can strip it.
 */

export type Muscle =
  | 'neck'
  | 'traps'
  | 'chest'
  | 'frontDelts'
  | 'sideDelts'
  | 'rearDelts'
  | 'lats'
  | 'lowerBack'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'calves';

export type Worked = { primary: Muscle[]; secondary: Muscle[] };

export const MUSCLE_LABELS: Record<Muscle, string> = {
  neck: 'Neck',
  traps: 'Traps',
  chest: 'Chest',
  frontDelts: 'Front delts',
  sideDelts: 'Side delts',
  rearDelts: 'Rear delts',
  lats: 'Lats',
  lowerBack: 'Lower back',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  abs: 'Abs',
  obliques: 'Obliques',
  glutes: 'Glutes',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  calves: 'Calves',
};

/** First match wins, so the list runs from the most specific movement to the most general. */
const RULES: [RegExp, Muscle[], Muscle[]][] = [
  // --- pressing
  [/incline (barbell|dumbbell)? ?(bench )?press/i, ['chest', 'frontDelts'], ['triceps']],
  [/bench press|chest press|dumbbell fly|cable fly|pec deck/i, ['chest'], ['frontDelts', 'triceps']],
  [/pike push[- ]?up/i, ['frontDelts', 'sideDelts'], ['triceps']],
  [/diamond push[- ]?up|close[- ]grip push[- ]?up/i, ['triceps', 'chest'], ['frontDelts']],
  [/push[- ]?up/i, ['chest'], ['frontDelts', 'triceps', 'abs']],
  [/overhead press|shoulder press|arnold|military press/i, ['frontDelts', 'sideDelts'], ['triceps', 'traps']],
  [/\bdip/i, ['chest', 'triceps'], ['frontDelts']],

  // --- shoulders and traps
  [/upright row/i, ['sideDelts', 'traps'], ['biceps']],
  [/lateral raise|side raise/i, ['sideDelts'], []],
  [/front raise/i, ['frontDelts'], []],
  [/rear delt|reverse fly|face pull/i, ['rearDelts'], ['traps', 'biceps']],
  [/shrug/i, ['traps'], ['forearms']],

  // --- pulling
  [/pull[- ]?up|chin[- ]?up|lat ?pulldown|pulldown/i, ['lats'], ['biceps', 'rearDelts', 'forearms']],
  [/inverted row|\brow\b/i, ['lats', 'traps'], ['biceps', 'rearDelts']],
  [/romanian deadlift/i, ['hamstrings', 'glutes'], ['lowerBack', 'forearms']],
  [/deadlift/i, ['hamstrings', 'glutes', 'lowerBack'], ['traps', 'lats', 'forearms', 'quads']],

  // --- arms
  [/hammer curl|reverse curl/i, ['biceps', 'forearms'], []],
  [/preacher curl|concentration curl|bicep|curl/i, ['biceps'], ['forearms']],
  [/pushdown|skullcrusher|kickback|overhead (band )?(triceps )?extension|tricep/i, ['triceps'], []],
  [/farmer/i, ['forearms', 'traps'], ['abs']],

  // --- legs
  [/leg extension/i, ['quads'], []],
  [/leg curl|nordic/i, ['hamstrings'], ['calves']],
  [/hip thrust|glute bridge/i, ['glutes'], ['hamstrings']],
  [/good morning|back raise|superman|hyperextension/i, ['lowerBack'], ['glutes', 'hamstrings']],
  [/calf|tib bar/i, ['calves'], []],
  [/front squat/i, ['quads'], ['glutes', 'abs']],
  [/squat|leg press|hack|lunge|step[- ]?up/i, ['quads', 'glutes'], ['hamstrings', 'calves']],

  // --- midsection
  [/russian twist|side plank|oblique|woodchop/i, ['obliques'], ['abs']],
  [/plank|dead bug|mountain climber|ab[- ]?wheel|hanging leg raise|leg raise|crunch|sit[- ]?up/i, ['abs'], ['obliques']],

  // --- conditioning
  [/burpee|thruster/i, ['quads', 'chest'], ['frontDelts', 'abs', 'glutes']],
  [/jump|sprint|run|bike|cycl|row(ing)? machine|elliptical|treadmill|stair/i, ['quads', 'calves'], ['glutes', 'hamstrings']],
  [/bear crawl|high knees/i, ['abs', 'quads'], ['frontDelts']],
  [/kettlebell swing/i, ['glutes', 'hamstrings'], ['lowerBack', 'abs']],
];

/** When the name says nothing, the category still does. */
const BY_CATEGORY: Record<string, Worked> = {
  Chest: { primary: ['chest'], secondary: ['frontDelts', 'triceps'] },
  Back: { primary: ['lats'], secondary: ['biceps', 'traps'] },
  Biceps: { primary: ['biceps'], secondary: ['forearms'] },
  Triceps: { primary: ['triceps'], secondary: [] },
  Shoulders: { primary: ['frontDelts', 'sideDelts'], secondary: ['traps'] },
  Legs: { primary: ['quads', 'glutes'], secondary: ['hamstrings', 'calves'] },
  Abs: { primary: ['abs'], secondary: ['obliques'] },
  Cardio: { primary: ['quads', 'calves'], secondary: [] },
};

const EMPTY: Worked = { primary: [], secondary: [] };

export function musclesFor(name: string, category?: string): Worked {
  for (const [re, primary, secondary] of RULES) {
    if (re.test(name)) return { primary, secondary };
  }
  return (category && BY_CATEGORY[category]) || EMPTY;
}

/** A one-line summary for a row that has no room for a drawing. */
export function describeMuscles(worked: Worked): string {
  return worked.primary.map((m) => MUSCLE_LABELS[m]).join(', ');
}

/* ------------------------------------------------------------------ what it looks like */

/**
 * How to draw the exercise, as opposed to what it works. A lit-up muscle says "biceps"; it takes
 * a dumbbell in a bent arm to say "dumbbell curl". Both are read off the name.
 *
 * The equipment regexes deliberately repeat the ones in `planner.ts`: that module answers "can
 * this person do this exercise", this one answers "what do we draw", and the two are free to
 * disagree. Neither file may import the other, since the test runner strips types rather than
 * compiling and cannot follow extensionless imports between them.
 */

/** Where the arms are. The legs stay put: a lit quad and a barbell already read as a squat. */
export type Pose = 'down' | 'curl' | 'overhead' | 'lateral';

export type Implement = 'none' | 'dumbbell' | 'barbell' | 'kettlebell' | 'cable' | 'machine' | 'band' | 'pullupBar';

/** Where the implement sits. Hands for most things, shoulders for a squat, overhead for a bar. */
export type Hold = 'hands' | 'shoulders' | 'overhead';

export type Look = { pose: Pose; implement: Implement; hold: Hold };

const IMPLEMENT_WORDS: [RegExp, Implement][] = [
  [/\bband\b|banded/i, 'band'],
  [/kettlebell|goblet/i, 'kettlebell'],
  [/bench dip|chair dip/i, 'none'],
  [/cable|pulldown|pushdown|face pull/i, 'cable'],
  [/machine|leg press|hack squat|leg extension|leg curl|t-bar|smith|seated calf/i, 'machine'],
  [/barbell|deadlift|overhead press|skullcrusher|preacher|tib bar|landmine/i, 'barbell'],
  [/dumbbell|hammer curl|arnold|lateral raise|front raise|rear delt|farmer|upright row/i, 'dumbbell'],
  [/pull[- ]?up|chin[- ]?up|hanging/i, 'pullupBar'],
];

function implementFor(name: string): Implement {
  for (const [re, kit] of IMPLEMENT_WORDS) if (re.test(name)) return kit;
  return 'none';
}

/** Poses, most specific first. A name that matches nothing just stands there. */
const POSE_WORDS: [RegExp, Pose][] = [
  [/pull[- ]?up|chin[- ]?up|hanging|pulldown/i, 'overhead'],
  [/lateral raise|front raise|rear delt|reverse fly|fly|face pull/i, 'lateral'],
  [/pike push[- ]?up|overhead press|shoulder press|arnold|military press|bench press|chest press/i, 'overhead'],
  [/overhead (band )?(triceps )?extension/i, 'overhead'],
  [/curl/i, 'curl'],
  [/upright row|shrug/i, 'curl'],
];

export function lookFor(name: string): Look {
  const implement = implementFor(name);
  const pose = POSE_WORDS.find(([re]) => re.test(name))?.[1] ?? 'down';

  // A bar you hang from is above you; a bar you squat with sits on your shoulders.
  if (implement === 'pullupBar') return { pose: 'overhead', implement, hold: 'overhead' };
  if (/squat|lunge|step[- ]?up|good morning/i.test(name) && implement !== 'machine') {
    return { pose: 'down', implement, hold: 'shoulders' };
  }
  if (pose === 'overhead' && implement !== 'none' && implement !== 'machine') {
    return { pose, implement, hold: 'overhead' };
  }
  return { pose, implement, hold: 'hands' };
}

/* ------------------------------------------------------------------ stretches */

/**
 * What a stretch lengthens. Stretches carry a body part on the row already, so that is the
 * fallback; the name is still checked first, because "Pigeon" and "Couch Stretch" say far more
 * than "Hips" does.
 */
const STRETCH_RULES: [RegExp, Muscle[], Muscle[]][] = [
  [/hamstring|forward fold|toe touch|pike stretch|standing fold/i, ['hamstrings'], ['calves', 'lowerBack']],
  [/couch stretch|quad|saddle/i, ['quads'], ['glutes']],
  [/pigeon|figure ?4|glute/i, ['glutes'], ['lowerBack']],
  [/hip flexor|lunge|90\/90|frog|butterfly|straddle|groin|adductor/i, ['glutes', 'quads'], ['lowerBack']],
  [/calf|soleus|achilles|downward dog/i, ['calves'], ['hamstrings']],
  [/doorway|pec|chest/i, ['chest'], ['frontDelts']],
  [/child'?s pose|puppy|lat /i, ['lats'], ['rearDelts', 'lowerBack']],
  [/thread the needle|cross[- ]body|sleeper|shoulder|archer/i, ['rearDelts', 'sideDelts'], ['chest']],
  [/neck|levator|upper trap/i, ['neck'], ['traps']],
  [/cobra|cat[- ]cow|spinal twist|twist|side bend/i, ['abs', 'obliques'], ['lowerBack']],
  [/wrist|forearm/i, ['forearms'], []],
  [/tricep/i, ['triceps'], []],
  [/bicep/i, ['biceps'], ['chest']],
  [/stomach vacuum|hollow/i, ['abs'], []],
];

/** Body parts as the stretch catalogue names them. */
const BY_AREA: Record<string, Worked> = {
  Neck: { primary: ['neck'], secondary: ['traps'] },
  Shoulders: { primary: ['frontDelts', 'sideDelts', 'rearDelts'], secondary: [] },
  Chest: { primary: ['chest'], secondary: ['frontDelts'] },
  Back: { primary: ['lats', 'lowerBack'], secondary: ['traps'] },
  Arms: { primary: ['biceps', 'triceps'], secondary: ['forearms'] },
  Core: { primary: ['abs', 'obliques'], secondary: [] },
  Hips: { primary: ['glutes', 'quads'], secondary: ['lowerBack'] },
  Glutes: { primary: ['glutes'], secondary: ['hamstrings'] },
  Hamstrings: { primary: ['hamstrings'], secondary: ['calves'] },
  Quads: { primary: ['quads'], secondary: ['glutes'] },
  'Calves & Feet': { primary: ['calves'], secondary: ['hamstrings'] },
  'Full Body': { primary: ['lats', 'quads', 'hamstrings'], secondary: ['chest', 'calves'] },
};

export function stretchMusclesFor(name: string, area?: string): Worked {
  for (const [re, primary, secondary] of STRETCH_RULES) {
    if (re.test(name)) return { primary, secondary };
  }
  return (area && BY_AREA[area]) || EMPTY;
}
