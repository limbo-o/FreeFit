import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDo,
  equipmentFor,
  exerciseCountFor,
  generateHiitPlan,
  generateStretchPlan,
  generateWorkoutPlan,
  patternFor,
  repRangeFor,
  roleFor,
  splitFor,
  splitLabel,
  startingWeight,
  stretchSeconds,
} from '../planner.ts';

const CATALOGUE = [
  ['Flat Barbell Bench Press', 'Chest'],
  ['Flat Dumbbell Bench Press', 'Chest'],
  ['Cable Fly', 'Chest'],
  ['Push Up', 'Chest'],
  ['Dips', 'Chest'],
  ['Barbell Row', 'Back'],
  ['Lat Pulldown', 'Back'],
  ['Pull Up', 'Back'],
  ['Seated Cable Row', 'Back'],
  ['Deadlift', 'Back'],
  ['Barbell Squat', 'Legs'],
  ['Leg Press', 'Legs'],
  ['Romanian Deadlift', 'Legs'],
  ['Lying Leg Curl', 'Legs'],
  ['Leg Extension', 'Legs'],
  ['Seated Calf Raise', 'Legs'],
  ['Bodyweight Squat', 'Legs'],
  ['Overhead Press', 'Shoulders'],
  ['Dumbbell Shoulder Press', 'Shoulders'],
  ['Lateral Raise', 'Shoulders'],
  ['Face Pull', 'Shoulders'],
  ['Barbell Curl', 'Biceps'],
  ['Dumbbell Curl', 'Biceps'],
  ['Hammer Curl', 'Biceps'],
  ['Cable Pushdown', 'Triceps'],
  ['Skullcrusher', 'Triceps'],
  ['Dumbbell Overhead Triceps Extension', 'Triceps'],
  ['Plank', 'Abs'],
  ['Crunch', 'Abs'],
  ['Hanging Leg Raise', 'Abs'],
  ['Running', 'Cardio'],
].map(([name, category]) => ({ name, category }));

const ALL = ['barbell', 'dumbbell', 'machine', 'cable', 'bar', 'bands', 'bodyweight', 'cardio'];

const profile = (over = {}) => ({
  heightCm: 180,
  weightKg: 80,
  experience: 'beginner',
  daysPerWeek: 3,
  sessionMinutes: 60,
  equipment: ALL,
  goal: 'muscle',
  focus: [],
  ...over,
});

/* --- classification --- */

test('equipmentFor reads the kit off the name, most specific first', () => {
  assert.equal(equipmentFor('Rowing Machine'), 'cardio'); // not 'machine'
  assert.equal(equipmentFor('Seated Cable Row'), 'cable');
  assert.equal(equipmentFor('Lateral Machine Raise'), 'machine');
  assert.equal(equipmentFor('Lat Pulldown'), 'cable');
  assert.equal(equipmentFor('Barbell Row'), 'barbell');
  assert.equal(equipmentFor('Hammer Curl'), 'dumbbell');
  assert.equal(equipmentFor('Pull Up'), 'bar');
  assert.equal(equipmentFor('Plank'), 'bodyweight');
});

test('a bar in the name is not a pull-up bar', () => {
  assert.equal(equipmentFor('Tib Bar'), 'barbell');
  assert.equal(equipmentFor('T-Bar Row'), 'machine');
});

test('seated calf work needs the machine, standing calf work does not', () => {
  assert.equal(equipmentFor('Seated Calf Raise'), 'machine');
  assert.equal(equipmentFor('Standing Calf Raise'), 'bodyweight');
  assert.equal(canDo('Seated Calf Raise', []), false);
});

test('a tib bar is not loaded like a calf raise', () => {
  assert.ok(startingWeight('Tib Bar', 80, 'intermediate') < 10);
});

test('bodyweight is always available, everything else has to be owned', () => {
  assert.equal(canDo('Push Up', []), true);
  assert.equal(canDo('Barbell Squat', []), false);
  assert.equal(canDo('Barbell Squat', ['barbell']), true);
});

test('roleFor and patternFor split a leg day up', () => {
  assert.equal(roleFor('Barbell Squat'), 'compound');
  assert.equal(roleFor('Lateral Raise'), 'isolation');
  assert.equal(patternFor('Barbell Squat'), 'squat');
  assert.equal(patternFor('Romanian Deadlift'), 'hinge');
  assert.equal(patternFor('Lying Leg Curl'), 'hinge');
  assert.equal(patternFor('Seated Calf Raise'), 'calf');
});

/* --- shape of the week --- */

test('the split follows the days asked for', () => {
  assert.deepEqual(splitFor(1).map((s) => s.name), ['Full Body']);
  assert.deepEqual(splitFor(3).map((s) => s.name), ['Push', 'Pull', 'Legs']);
  assert.equal(splitFor(6).length, 6);
  assert.equal(splitFor(99).length, 6, 'capped at six');
  assert.equal(splitFor(0).length, 1, 'never produces an empty week');
});

test('a generated block is named after the split it actually is', () => {
  assert.equal(splitLabel(3), '3-day Push / Pull / Legs');
  assert.equal(splitLabel(4), '4-day Upper / Lower');
  assert.equal(splitLabel(1), '1-day Full Body');
  assert.equal(splitLabel(6), '6-day Push / Pull / Legs');
  assert.equal(splitLabel(5), '5-day split', 'too many parts to list');
});

test('session length sets the number of exercises, within sane bounds', () => {
  assert.equal(exerciseCountFor(30), 3);
  assert.equal(exerciseCountFor(60), 7);
  assert.equal(exerciseCountFor(240), 8, 'capped');
  assert.equal(exerciseCountFor(5), 3, 'floored');
});

/* --- starting weights --- */

test('starting weight scales with bodyweight and experience, and rounds to the plate', () => {
  const novice = startingWeight('Barbell Squat', 80, 'beginner');
  const strong = startingWeight('Barbell Squat', 80, 'advanced');
  assert.equal(novice, 32.5);
  assert.ok(strong > novice);
  assert.equal(strong % 2.5, 0);
});

test('bodyweight and bar movements start at zero, so they progress on reps', () => {
  assert.equal(startingWeight('Pull Up', 80, 'advanced'), 0);
  assert.equal(startingWeight('Plank', 80, 'advanced'), 0);
});

test('an unknown bodyweight still produces a usable number', () => {
  assert.ok(startingWeight('Barbell Squat', null, 'beginner') > 0);
});

/* --- the workout plan --- */

test('generates one template per training day, each with the right number of exercises', () => {
  const plan = generateWorkoutPlan(profile({ daysPerWeek: 3, sessionMinutes: 60 }), CATALOGUE);
  assert.deepEqual(plan.map((t) => t.name), ['Push', 'Pull', 'Legs']);
  for (const t of plan) assert.equal(t.exercises.length, 7);
});

test('never prescribes kit the user does not have', () => {
  const plan = generateWorkoutPlan(profile({ equipment: [] }), CATALOGUE);
  const names = plan.flatMap((t) => t.exercises.map((e) => e.name));
  assert.ok(names.length > 0, 'bodyweight only still produces a plan');
  for (const n of names) assert.equal(equipmentFor(n), 'bodyweight', `${n} needs kit`);
});

test('no template repeats an exercise', () => {
  for (const t of generateWorkoutPlan(profile({ daysPerWeek: 6 }), CATALOGUE)) {
    const names = t.exercises.map((e) => e.name);
    assert.equal(new Set(names).size, names.length, t.name);
  }
});

test('cardio is left to the HIIT tab', () => {
  const plan = generateWorkoutPlan(profile(), CATALOGUE);
  assert.ok(!plan.flatMap((t) => t.exercises).some((e) => e.category === 'Cardio'));
});

test('a leg day covers both a squat and a hinge', () => {
  const legs = generateWorkoutPlan(profile({ daysPerWeek: 3 }), CATALOGUE).find((t) => t.name === 'Legs');
  const patterns = legs.exercises.map((e) => patternFor(e.name));
  assert.ok(patterns.includes('squat'), 'has a squat');
  assert.ok(patterns.includes('hinge'), 'has a hinge');
});

test('the goal picks the rep range', () => {
  const strength = generateWorkoutPlan(profile({ goal: 'strength' }), CATALOGUE);
  const compound = strength.flatMap((t) => t.exercises).find((e) => roleFor(e.name) === 'compound');
  assert.deepEqual([compound.repMin, compound.repMax], [4, 6]);
});

test('a dumbbell weight is what goes in one hand, not a barbell number', () => {
  // /row/ would otherwise price an upright row like a barbell row.
  assert.ok(startingWeight('Dumbbell Upright Row', 80, 'advanced') < startingWeight('Barbell Row', 80, 'advanced') / 2);
  assert.ok(startingWeight('Goblet Squat', 80, 'advanced') < startingWeight('Barbell Squat', 80, 'advanced') / 2);
});

test('two sessions of the same shape are not the same session', () => {
  const plan = generateWorkoutPlan(profile({ daysPerWeek: 4, sessionMinutes: 45 }), CATALOGUE);
  const a = plan.find((t) => t.name === 'Upper A').exercises.map((e) => e.name);
  const b = plan.find((t) => t.name === 'Upper B').exercises.map((e) => e.name);
  assert.deepEqual(a.filter((n) => b.includes(n)), [], 'the two upper days drew the same exercises');
});

test('variety never costs correctness: a hinge slot gets a hinge, used or not', () => {
  // The week's leg work is deliberately exhausted by Lower A, so Lower B has to repeat something.
  // It must still repeat the right movement rather than reach for an unused squat.
  const plan = generateWorkoutPlan(profile({ daysPerWeek: 4, sessionMinutes: 45 }), CATALOGUE);
  for (const t of plan.filter((x) => x.name.startsWith('Lower'))) {
    const hinges = t.exercises.filter((e) => patternFor(e.name) === 'hinge');
    assert.ok(hinges.length >= 1, `${t.name} has no hinge: ${t.exercises.map((e) => e.name).join(', ')}`);
  }
});

test('a focused category never drags an isolation above the session\u2019s compounds', () => {
  const plan = generateWorkoutPlan(profile({ daysPerWeek: 3, focus: ['Biceps'] }), CATALOGUE);
  const pull = plan.find((t) => t.name === 'Pull');
  assert.equal(roleFor(pull.exercises[0].name), 'compound', `opened with ${pull.exercises[0].name}`);
  assert.ok(pull.exercises.some((e) => e.category === 'Biceps'), 'but biceps still make the cut');
});

test('a leg day reaches for an isolation rather than a third squat pattern', () => {
  const legs = generateWorkoutPlan(profile({ daysPerWeek: 3, sessionMinutes: 60 }), CATALOGUE).find((t) => t.name === 'Legs');
  const compounds = legs.exercises.filter((e) => roleFor(e.name) === 'compound');
  assert.ok(compounds.length <= 3, `${compounds.length} compounds on a leg day`);
});

test('a focused category is pulled into the session rather than cut from it', () => {
  const plan = generateWorkoutPlan(profile({ daysPerWeek: 3, sessionMinutes: 30, focus: ['Abs'] }), CATALOGUE);
  assert.ok(plan.every((t) => t.exercises.some((e) => e.category === 'Abs')), 'abs survive a short session');
});

/* --- stretch --- */

const STRETCHES = [
  ['Neck Rolls', 'Neck', false, 60, 0],
  ['Chest Opener', 'Chest', false, 60, 0],
  ['Child’s Pose', 'Back', false, 120, 0],
  ['Hip Flexor Lunge', 'Hips', true, 60, 0],
  ['Pigeon', 'Glutes', true, 60, 0],
  ['Hamstring Flex', 'Hamstrings', true, 60, 30],
  ['Quad Pull', 'Quads', true, 45, 0],
  ['Calf Step', 'Calves & Feet', true, 45, 0],
].map(([name, area, twoSided, defaultSeconds, defaultReps]) => ({ name, area, twoSided, defaultSeconds, defaultReps }));

test('a two-sided stretch costs twice its per-side hold', () => {
  assert.equal(stretchSeconds({ twoSided: true, defaultSeconds: 60 }), 120);
  assert.equal(stretchSeconds({ twoSided: false, defaultSeconds: 60 }), 60);
});

test('stretch routines fit the session length and never repeat within a routine', () => {
  const plan = generateStretchPlan({ daysPerWeek: 3, sessionMinutes: 10, focus: [], avoid: [] }, STRETCHES);
  assert.equal(plan.length, 3);
  for (const r of plan) {
    const names = r.items.map((i) => i.name);
    assert.equal(new Set(names).size, names.length, r.name);
    assert.ok(r.items.length > 0);
    const total = r.items.reduce((a, i) => a + i.seconds, 0);
    assert.ok(total <= 10 * 60, `${r.name} is ${total}s`);
  }
});

test('avoided body parts never appear; focused ones appear in every routine', () => {
  const plan = generateStretchPlan({ daysPerWeek: 3, sessionMinutes: 8, focus: ['Hamstrings'], avoid: ['Neck'] }, STRETCHES);
  const byName = Object.fromEntries(STRETCHES.map((s) => [s.name, s.area]));
  for (const r of plan) {
    const areas = r.items.map((i) => byName[i.name]);
    assert.ok(!areas.includes('Neck'), 'avoided');
    assert.ok(areas.includes('Hamstrings'), 'focused');
  }
});

test('stretching every day still only needs four routines to cycle', () => {
  assert.equal(generateStretchPlan({ daysPerWeek: 7, sessionMinutes: 10, focus: [], avoid: [] }, STRETCHES).length, 4);
});

/* --- HIIT --- */

const HIIT = [
  ['Assault Bike', 'Machine', 'interval', 20, 40, 8],
  ['Rower', 'Machine', 'steady', 1200, 0, 1],
  ['Burpees', 'Bodyweight', 'interval', 30, 30, 10],
  ['Kettlebell Swing', 'Equipment', 'interval', 30, 30, 10],
].map(([name, category, kind, workSeconds, restSeconds, rounds]) => ({ name, category, kind, workSeconds, restSeconds, rounds }));

test('a HIIT session is warm-up, work, cool-down', () => {
  const [routine] = generateHiitPlan({ daysPerWeek: 1, sessionMinutes: 20, groups: ['Machine'], intensity: 'moderate' }, HIIT);
  assert.equal(routine.blocks[0].kind, 'steady');
  assert.match(routine.blocks[0].name, /warm-up/);
  assert.match(routine.blocks.at(-1).name, /cool-down/);
  assert.ok(routine.blocks.some((b) => b.kind === 'interval'));
});

test('easier means longer rests, not shorter efforts', () => {
  const opts = { daysPerWeek: 1, sessionMinutes: 20, groups: ['Bodyweight'], intensity: 'easy' };
  const easy = generateHiitPlan(opts, HIIT)[0].blocks.find((b) => b.kind === 'interval');
  const hard = generateHiitPlan({ ...opts, intensity: 'hard' }, HIIT)[0].blocks.find((b) => b.kind === 'interval');
  assert.equal(easy.workSeconds, hard.workSeconds);
  assert.ok(easy.restSeconds > hard.restSeconds);
});

test('only the groups the user can use are drawn from', () => {
  const [routine] = generateHiitPlan({ daysPerWeek: 1, sessionMinutes: 20, groups: ['Bodyweight'], intensity: 'hard' }, HIIT);
  for (const b of routine.blocks) assert.match(b.name, /Burpees/);
});

test('no usable equipment at all yields no plan rather than a broken one', () => {
  assert.deepEqual(generateHiitPlan({ daysPerWeek: 2, sessionMinutes: 20, groups: ['Nothing'], intensity: 'hard' }, HIIT), []);
});


/* --- found on the simulator: a home gym (no machines, no cables), get stronger, 4 days --- */

// The app's own catalogue, as far as these sessions reach into it.
const HOME = [
  ['Flat Barbell Bench Press', 'Chest'], ['Flat Dumbbell Bench Press', 'Chest'], ['Diamond Push Up', 'Chest'],
  ['Dumbbell Fly', 'Chest'], ['Push Up', 'Chest'],
  ['Barbell Row', 'Back'], ['Dumbbell Row', 'Back'], ['Pull Up', 'Back'], ['Chin Up', 'Back'], ['Back Raises', 'Back'],
  ['Barbell Squat', 'Legs'], ['Barbell Front Squat', 'Legs'], ['Bodyweight Squat', 'Legs'], ['Goblet Squat', 'Legs'],
  ['Step Up', 'Legs'], ['Walking Lunge', 'Legs'], ['Romanian Deadlift', 'Legs'], ['Hip Thrust', 'Legs'],
  ['Nordic Curl', 'Legs'], ['Standing Calf Raise', 'Legs'], ['Leg Press', 'Legs'],
  ['Overhead Press', 'Shoulders'], ['Arnold Dumbbell Press', 'Shoulders'], ['Rear Delt Fly', 'Shoulders'],
  ['Barbell Curl', 'Biceps'], ['Hammer Curl', 'Biceps'],
  ['Dumbbell Kickback', 'Triceps'], ['Skullcrusher', 'Triceps'],
  ['Plank', 'Abs'],
].map(([name, category]) => ({ name, category }));
const homeGym = (over = {}) =>
  profile({ daysPerWeek: 4, sessionMinutes: 45, goal: 'strength', equipment: ['barbell', 'dumbbell', 'bar'], ...over });

test('four days: both upper sessions train the back, not one back day to two chest days', () => {
  for (const days of [4]) {
    const plan = generateWorkoutPlan(homeGym({ daysPerWeek: days }), HOME);
    for (const t of plan.filter((x) => x.name.startsWith('Upper'))) {
      assert.ok(t.exercises.some((e) => e.category === 'Back'), `${t.name} has no back work: ${t.exercises.map((e) => e.name).join(', ')}`);
      assert.ok(t.exercises.some((e) => e.category === 'Chest'), `${t.name} has no chest work`);
    }
  }
});

test('two days: both full-body sessions train legs', () => {
  const plan = generateWorkoutPlan(homeGym({ daysPerWeek: 2 }), HOME);
  for (const t of plan) assert.ok(t.exercises.some((e) => e.category === 'Legs'), `${t.name} has no legs`);
});

test('with a barbell to hand, main lifts are loaded rather than bodyweight', () => {
  const plan = generateWorkoutPlan(homeGym(), HOME);
  for (const t of plan) {
    const first = t.exercises[0];
    assert.notEqual(equipmentFor(first.name), 'bodyweight', `${t.name} opens with ${first.name}`);
  }
  // A bodyweight compound can still turn up as an accessory, but never ahead of a loaded one.
  for (const t of plan) {
    const kinds = t.exercises.filter((e) => roleFor(e.name) === 'compound').map((e) => equipmentFor(e.name) === 'bodyweight');
    assert.deepEqual(kinds, [...kinds].sort(), `${t.name}: ${t.exercises.map((e) => e.name).join(', ')}`);
  }
});

test('bodyweight work never gets a strength rep range', () => {
  assert.deepEqual(repRangeFor('Bodyweight Squat', 'strength', 0), [12, 20]);
  assert.deepEqual(repRangeFor('Walking Lunge', 'strength', 0), [12, 20]);
  assert.deepEqual(repRangeFor('Pull Up', 'strength', 0), [5, 8], 'bar work is hard enough for a lower range');
  assert.deepEqual(repRangeFor('Barbell Squat', 'strength', 60), [4, 6]);
  assert.deepEqual(repRangeFor('Nordic Curl', 'general', 0), [4, 8], 'hard at any level');
  const plan = generateWorkoutPlan(homeGym(), HOME);
  for (const e of plan.flatMap((t) => t.exercises)) {
    if (e.weightKg === 0 && equipmentFor(e.name) === 'bodyweight' && !/nordic/i.test(e.name)) assert.ok(e.repMin >= 12, `${e.name} at ${e.repMin} reps`);
  }
});

test('a loaded movement never starts at 0 kg', () => {
  assert.ok(startingWeight('Dumbbell Kickback', 75, 'intermediate') > 0);
  assert.ok(startingWeight('Hip Thrust', 75, 'beginner') > 0);
  const plan = generateWorkoutPlan(homeGym(), HOME);
  for (const e of plan.flatMap((t) => t.exercises)) {
    const kit = equipmentFor(e.name);
    if (kit === 'barbell' || kit === 'dumbbell') assert.ok(e.weightKg > 0, `${e.name} starts at 0 kg`);
  }
});

test('a hip thrust needs the barbell', () => {
  assert.equal(equipmentFor('Hip Thrust'), 'barbell');
  assert.equal(equipmentFor('Glute Bridge'), 'bodyweight');
});

test('an upper day never carries the deadlift', () => {
  for (const days of [2, 4, 5]) {
    const plan = generateWorkoutPlan(profile({ daysPerWeek: days }), CATALOGUE);
    for (const t of plan.filter((x) => /Upper|Full Body B/.test(x.name) && !/Full Body B/.test(x.name))) {
      assert.ok(!t.exercises.some((e) => /deadlift/i.test(e.name)), `${t.name}: ${t.exercises.map((e) => e.name).join(', ')}`);
    }
  }
});

test('a session does not do the same movement twice under two names', () => {
  for (const [days, equipment] of [[4, ['barbell', 'dumbbell', 'bar']], [2, ALL], [3, ALL]]) {
    const plan = generateWorkoutPlan(profile({ daysPerWeek: days, sessionMinutes: 45, equipment }), [
      ...HOME,
      { name: 'Single-Arm Dumbbell Row', category: 'Back' },
      { name: 'Deadlift', category: 'Back' },
    ]);
    for (const t of plan) {
      const rows = t.exercises.filter((e) => /\brow\b/i.test(e.name));
      const deadlifts = t.exercises.filter((e) => /deadlift/i.test(e.name));
      assert.ok(rows.length <= 1, `${t.name} rows twice: ${rows.map((e) => e.name).join(', ')}`);
      if (!/Pull/.test(t.name)) assert.ok(deadlifts.length <= 1, `${t.name} deadlifts twice`);
    }
  }
});

test('every session lists its compounds before its isolation work', () => {
  for (const days of [1, 2, 3, 4, 5, 6]) {
    for (const t of generateWorkoutPlan(profile({ daysPerWeek: days, sessionMinutes: 75 }), CATALOGUE)) {
      const kinds = t.exercises.map((e) => (roleFor(e.name) === 'compound' ? 0 : 1));
      assert.deepEqual(kinds, [...kinds].sort(), `${days} days, ${t.name}: ${t.exercises.map((e) => e.name).join(', ')}`);
    }
  }
});

test('a held exercise is prescribed in seconds, with no rep range to climb', () => {
  const catalogue = [...CATALOGUE.filter((e) => e.category !== 'Abs'), { name: 'Plank', category: 'Abs', measure: 'time' }];
  for (const [experience, seconds] of [['beginner', 30], ['advanced', 60]]) {
    const plan = generateWorkoutPlan(profile({ daysPerWeek: 3, focus: ['Abs'], experience }), catalogue);
    const plank = plan.flatMap((t) => t.exercises).find((e) => e.name === 'Plank');
    assert.ok(plank, 'plank made the cut');
    assert.equal(plank.timed, true);
    assert.equal(plank.reps, seconds);
    assert.equal(plank.weightKg, 0);
  }
});

/* --- variety --- */
import { alternativesFor, angleOf, dueForVariety, rotatable, swapWeight } from '../planner.ts';
import { musclesFor } from '../muscles.ts';

const ALL_KIT = ['barbell', 'dumbbell', 'machine', 'cable', 'bar', 'bands'];
const CAT = [
  ['Flat Barbell Bench Press', 'Chest'], ['Flat Dumbbell Bench Press', 'Chest'], ['Incline Barbell Bench Press', 'Chest'],
  ['Incline Dumbbell Bench Press', 'Chest'], ['Cable Fly', 'Chest'], ['Dumbbell Fly', 'Chest'], ['Push Up', 'Chest'],
  ['Barbell Curl', 'Biceps'], ['Dumbbell Curl', 'Biceps'], ['Hammer Curl', 'Biceps'], ['Incline Dumbbell Curl', 'Biceps'], ['Preacher Curl', 'Biceps'],
  ['Cable Pushdown', 'Triceps'], ['Dumbbell Overhead Triceps Extension', 'Triceps'], ['Skullcrusher', 'Triceps'], ['Dumbbell Kickback', 'Triceps'],
  ['Lateral Raise', 'Shoulders'], ['Lateral Machine Raise', 'Shoulders'], ['Band Lateral Raise', 'Shoulders'], ['Rear Delt Fly', 'Shoulders'], ['Dumbbell Front Raise', 'Shoulders'],
  ['Leg Extension', 'Legs'], ['Bulgarian Split Squat', 'Legs'], ['Lying Leg Curl', 'Legs'], ['Nordic Curl', 'Legs'], ['Romanian Deadlift', 'Legs'],
  ['Plank', 'Abs', 'time'], ['Side Plank', 'Abs', 'time'], ['Crunch', 'Abs'],
].map(([name, category, measure]) => ({ name, category, measure: measure ?? 'reps' }));
const ctx = (over = {}) => ({ owned: ALL_KIT, exclude: new Set(), known: new Set(), primaryOf: (n, c) => musclesFor(n, c).primary, ...over });
const firstAlt = (name, over) => alternativesFor(CAT.find((e) => e.name === name), CAT, ctx(over))[0]?.name;

test('a swap trains the same muscle from another angle', () => {
  assert.equal(angleOf('Incline Dumbbell Bench Press'), 'incline bench press');
  assert.match(firstAlt('Barbell Curl'), /Hammer|Incline|Preacher/, 'not just a dumbbell curl');
  assert.match(firstAlt('Cable Pushdown'), /Overhead|Skullcrusher|Kickback/);
  assert.match(firstAlt('Flat Dumbbell Bench Press'), /Incline/);
  // Side delts stay side delts: never a front or rear raise in place of a lateral raise.
  for (const alt of alternativesFor(CAT.find((e) => e.name === 'Lateral Raise'), CAT, ctx())) {
    assert.ok(musclesFor(alt.name, alt.category).primary.includes('sideDelts'), alt.name);
  }
});

test('a leg swap keeps the movement pattern: a hinge for a hinge', () => {
  const withSeated = [...CAT, { name: 'Seated Leg Curl', category: 'Legs', measure: 'reps' }];
  const alts = alternativesFor(CAT.find((e) => e.name === 'Lying Leg Curl'), withSeated, ctx()).map((a) => a.name);
  assert.equal(alts[0], 'Seated Leg Curl');
  assert.ok(!alts.includes('Nordic Curl'), 'a machine curl never becomes bodyweight');
  // Nothing close enough (the only squat pattern left is a compound): it stays as it is.
  assert.equal(firstAlt('Leg Extension'), undefined);
});

test('a swap never needs kit the user lacks, nor repeats what is already in the plan', () => {
  const homeAlt = firstAlt('Cable Pushdown', { owned: ['dumbbell'] });
  assert.equal(equipmentFor(homeAlt), 'dumbbell');
  const alts = alternativesFor(CAT.find((e) => e.name === 'Barbell Curl'), CAT, ctx({ exclude: new Set(['Hammer Curl', 'Incline Dumbbell Curl', 'Preacher Curl']) }));
  assert.ok(!alts.some((a) => ['Hammer Curl', 'Incline Dumbbell Curl', 'Preacher Curl'].includes(a.name)));
});

test('known exercises are preferred, and ties rotate over time', () => {
  const known = firstAlt('Barbell Curl', { known: new Set(['Preacher Curl']) });
  assert.equal(known, 'Preacher Curl');
  const a = firstAlt('Barbell Curl', { offset: 0 });
  const b = firstAlt('Barbell Curl', { offset: 1 });
  assert.notEqual(a, b, 'a slot cycles through its variations');
});

test('a generated plan rotates its accessories, never its main lifts or holds', () => {
  const session = ['Flat Barbell Bench Press', 'Incline Dumbbell Bench Press', 'Cable Fly', 'Cable Pushdown', 'Lateral Raise', 'Plank'].map((n) => CAT.find((e) => e.name === n));
  const free = rotatable(session).map((e) => e.name);
  assert.deepEqual(free, ['Cable Fly', 'Cable Pushdown', 'Lateral Raise']);
  assert.deepEqual(rotatable([{ ...session[2], pinned: true }]), []);
});

test('each exercise swaps on its own schedule, two at most a session, most overdue first', () => {
  const ex = (id, every, from, measure = 'reps') => ({ id, every, from, measure });
  const ids = (list) => list.map((s) => s.id);
  // Six runs done: every 6 from 0 is due; every 8 isn't yet; off never is.
  assert.deepEqual(ids(dueForVariety([ex(1, 6, 0), ex(2, 8, 0), ex(3, 0, 0)], 6)), [1]);
  assert.deepEqual(ids(dueForVariety([ex(1, 6, 0)], 5)), [], 'not before its time');
  // Switched on later (from 4): it counts from then.
  assert.deepEqual(ids(dueForVariety([ex(1, 4, 4)], 7)), []);
  assert.deepEqual(ids(dueForVariety([ex(1, 4, 4)], 8)), [1]);
  // Three due at once: the two most overdue go, the third waits a run.
  const three = [ex(1, 4, 0), ex(2, 4, 2), ex(3, 4, 0)];
  assert.deepEqual(ids(dueForVariety(three, 6)), [1, 3]);
  assert.deepEqual(ids(dueForVariety([ex(1, 4, 6), ex(2, 4, 2), ex(3, 4, 6)], 7)), [2], 'next run: the one that waited');
  assert.deepEqual(ids(dueForVariety([ex(1, 4, 0, 'time')], 9)), [], 'timed holds never swap');
});

test('the weight carried across a swap errs light, and history wins', () => {
  assert.equal(swapWeight({ name: 'Barbell Curl', weight: 30 }, { name: 'Hammer Curl', lastWeight: 14 }, 80), 14);
  const perHand = swapWeight({ name: 'Flat Barbell Bench Press', weight: 80 }, { name: 'Incline Dumbbell Bench Press', lastWeight: null }, 80);
  assert.ok(perHand > 20 && perHand < 40, `${perHand}`);
  assert.ok(swapWeight({ name: 'Cable Pushdown', weight: 30 }, { name: 'Skullcrusher', lastWeight: null }, 80) < 30);
  assert.equal(swapWeight({ name: 'Cable Fly', weight: 20 }, { name: 'Push Up', lastWeight: null }, 80), 0);
});

test('a loaded lift never swaps to bodyweight', () => {
  const cat = [
    ...CAT,
    { name: 'Overhead Press', category: 'Shoulders', measure: 'reps' },
    { name: 'Pike Push Up', category: 'Shoulders', measure: 'reps' },
    { name: 'Dumbbell Upright Row', category: 'Shoulders', measure: 'reps' },
    { name: 'Dumbbell Shoulder Press', category: 'Shoulders', measure: 'reps' },
  ];
  const alts = alternativesFor({ name: 'Overhead Press', category: 'Shoulders' }, cat, ctx()).map((a) => a.name);
  assert.ok(!alts.includes('Pike Push Up'), alts.join(', '));
  assert.ok(!alts.includes('Dumbbell Upright Row'), 'a press stays a press');
  assert.equal(alts[0], 'Dumbbell Shoulder Press');
});
