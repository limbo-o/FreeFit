import test from 'node:test';
import assert from 'node:assert/strict';
import { describeMuscles, musclesFor } from '../muscles.ts';

const primary = (name, category) => musclesFor(name, category).primary;

test('the big lifts map to what they actually train', () => {
  assert.deepEqual(primary('Flat Barbell Bench Press'), ['chest']);
  assert.deepEqual(primary('Barbell Squat'), ['quads', 'glutes']);
  assert.deepEqual(primary('Romanian Deadlift'), ['hamstrings', 'glutes']);
  assert.deepEqual(primary('Deadlift'), ['hamstrings', 'glutes', 'lowerBack']);
  assert.deepEqual(primary('Pull Up'), ['lats']);
  assert.deepEqual(primary('Overhead Press'), ['frontDelts', 'sideDelts']);
});

test('a romanian deadlift is a hinge, not a conventional pull', () => {
  // /deadlift/ would otherwise swallow it and add the lower back as primary.
  assert.ok(!primary('Romanian Deadlift').includes('lowerBack'));
  assert.ok(musclesFor('Romanian Deadlift').secondary.includes('lowerBack'));
});

test('push-up variations are told apart', () => {
  assert.deepEqual(primary('Push Up'), ['chest']);
  assert.deepEqual(primary('Diamond Push Up'), ['triceps', 'chest']);
  assert.deepEqual(primary('Pike Push Up'), ['frontDelts', 'sideDelts']);
});

test('raises are told apart by direction', () => {
  assert.deepEqual(primary('Lateral Raise'), ['sideDelts']);
  assert.deepEqual(primary('Dumbbell Front Raise'), ['frontDelts']);
  assert.deepEqual(primary('Rear Delt Fly'), ['rearDelts']);
  assert.deepEqual(primary('Standing Calf Raise'), ['calves'], 'a calf raise is not a delt raise');
  assert.deepEqual(primary('Hanging Leg Raise'), ['abs']);
});

test('a hammer curl brings the forearms in, a preacher curl does not', () => {
  assert.deepEqual(primary('Hammer Curl'), ['biceps', 'forearms']);
  assert.deepEqual(primary('Preacher Curl'), ['biceps']);
});

test('rowing the machine is cardio, rowing the barbell is back', () => {
  assert.deepEqual(primary('Barbell Row'), ['lats', 'traps']);
  assert.deepEqual(primary('Rowing Machine'), ['quads', 'calves']);
});

test('an unknown name still gets something from its category', () => {
  assert.deepEqual(primary('Some Novel Movement', 'Chest'), ['chest']);
  assert.deepEqual(primary('Some Novel Movement', 'Abs'), ['abs']);
});

test('an unknown name with no category is empty rather than wrong', () => {
  assert.deepEqual(musclesFor('Some Novel Movement'), { primary: [], secondary: [] });
});

test('primary and secondary never overlap', () => {
  for (const name of [
    'Flat Barbell Bench Press', 'Barbell Squat', 'Deadlift', 'Pull Up', 'Barbell Row',
    'Overhead Press', 'Hammer Curl', 'Cable Pushdown', 'Plank', 'Burpees', 'Kettlebell Swing',
  ]) {
    const { primary: p, secondary: s } = musclesFor(name);
    assert.deepEqual(p.filter((m) => s.includes(m)), [], name);
  }
});

test('describeMuscles reads as a sentence fragment', () => {
  assert.equal(describeMuscles(musclesFor('Barbell Squat')), 'Quads, Glutes');
  assert.equal(describeMuscles(musclesFor('Unknown')), '');
});

/* --- how it is drawn --- */

import { lookFor } from '../muscles.ts';

test('the implement is read off the name', () => {
  assert.equal(lookFor('Dumbbell Curl').implement, 'dumbbell');
  assert.equal(lookFor('Barbell Squat').implement, 'barbell');
  assert.equal(lookFor('Cable Pushdown').implement, 'cable');
  assert.equal(lookFor('Leg Press').implement, 'machine');
  assert.equal(lookFor('Band Curl').implement, 'band');
  assert.equal(lookFor('Goblet Squat').implement, 'kettlebell');
  assert.equal(lookFor('Push Up').implement, 'none');
});

test('a curl bends the arm, a press puts it overhead, a raise puts it out', () => {
  assert.equal(lookFor('Dumbbell Curl').pose, 'curl');
  assert.equal(lookFor('Overhead Press').pose, 'overhead');
  assert.equal(lookFor('Lateral Raise').pose, 'lateral');
  assert.equal(lookFor('Barbell Squat').pose, 'down');
});

test('a bar you hang from is overhead; a bar you squat with is on your shoulders', () => {
  assert.deepEqual(lookFor('Pull Up'), { pose: 'overhead', implement: 'pullupBar', hold: 'overhead' });
  assert.deepEqual(lookFor('Barbell Squat'), { pose: 'down', implement: 'barbell', hold: 'shoulders' });
  assert.equal(lookFor('Deadlift').hold, 'hands', 'a deadlift is held, not shouldered');
});

test('a machine is never held in the hands or put overhead', () => {
  assert.equal(lookFor('Hack Squat').hold, 'hands');
  assert.equal(lookFor('Leg Extension').implement, 'machine');
});

test('the classic example reads correctly end to end', () => {
  const look = lookFor('Dumbbell Curl');
  assert.deepEqual(look, { pose: 'curl', implement: 'dumbbell', hold: 'hands' });
  assert.deepEqual(primary('Dumbbell Curl'), ['biceps']);
});

/* --- stretches --- */

import { stretchMusclesFor } from '../muscles.ts';

test('a stretch is read from its name before its body part', () => {
  // "Hips" would say glutes and quads; the name says what it really opens up.
  assert.deepEqual(stretchMusclesFor('Pigeon Pose', 'Hips').primary, ['glutes']);
  assert.deepEqual(stretchMusclesFor('Couch Stretch', 'Hips').primary, ['quads']);
  assert.deepEqual(stretchMusclesFor("Child's Pose", 'Back').primary, ['lats']);
  assert.deepEqual(stretchMusclesFor('Doorway Chest Stretch', 'Chest').primary, ['chest']);
});

test('a stretch with an unremarkable name falls back to its body part', () => {
  assert.deepEqual(stretchMusclesFor('Seated Reach', 'Hamstrings').primary, ['hamstrings']);
  assert.deepEqual(stretchMusclesFor('Seated Reach', 'Calves & Feet').primary, ['calves']);
  assert.deepEqual(stretchMusclesFor('Seated Reach', 'Full Body').primary.length, 3);
});

test('a stretch with neither name nor body part is empty rather than wrong', () => {
  assert.deepEqual(stretchMusclesFor('Mystery Pose'), { primary: [], secondary: [] });
});

test('stretch primaries and secondaries never overlap', () => {
  for (const n of ['Pigeon Pose', 'Couch Stretch', "Child's Pose", 'Hamstring Flex', 'Neck Rolls', 'Cobra']) {
    const { primary: p, secondary: s } = stretchMusclesFor(n, 'Full Body');
    assert.deepEqual(p.filter((m) => s.includes(m)), [], n);
  }
});
