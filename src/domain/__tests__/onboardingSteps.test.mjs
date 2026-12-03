import test from 'node:test';
import assert from 'node:assert/strict';
import { modeOf, stepsFor } from '../onboardingSteps.ts';

test('nothing picked means nothing to ask beyond the first question', () => {
  assert.deepEqual(stepsFor([], {}), ['modes']);
});

test('a mode adds its path question, and nothing else until the path is chosen', () => {
  assert.deepEqual(stepsFor(['workout'], {}), ['modes', 'workout.path', 'review']);
});

test('choosing "generate" opens that mode’s questionnaire', () => {
  assert.deepEqual(stepsFor(['workout'], { workout: 'generate' }), [
    'modes',
    'workout.path',
    'workout.about',
    'workout.schedule',
    'workout.equipment',
    'workout.goal',
    'review',
  ]);
});

test('choosing "own" swaps the questionnaire for the walkthrough', () => {
  assert.deepEqual(stepsFor(['stretch'], { stretch: 'own' }), ['modes', 'stretch.path', 'stretch.own', 'review']);
});

test('modes are always set up in tab order, however they were ticked', () => {
  const steps = stepsFor(['hiit', 'workout'], { workout: 'own', hiit: 'own' });
  assert.deepEqual(steps, ['modes', 'workout.path', 'workout.own', 'hiit.path', 'hiit.own', 'review']);
});

test('the three modes can mix generated and hand-made plans', () => {
  const steps = stepsFor(['workout', 'stretch', 'hiit'], { workout: 'generate', stretch: 'own', hiit: 'generate' });
  assert.deepEqual(steps, [
    'modes',
    'workout.path',
    'workout.about',
    'workout.schedule',
    'workout.equipment',
    'workout.goal',
    'stretch.path',
    'stretch.own',
    'hiit.path',
    'hiit.schedule',
    'hiit.gear',
    'review',
  ]);
});

test('a path chosen for a mode that was then unticked is ignored', () => {
  assert.deepEqual(stepsFor(['stretch'], { workout: 'generate', stretch: 'own' }), ['modes', 'stretch.path', 'stretch.own', 'review']);
});

test('modeOf reads the mode off a step id', () => {
  assert.equal(modeOf('workout.equipment'), 'workout');
  assert.equal(modeOf('hiit.own'), 'hiit');
  assert.equal(modeOf('modes'), null);
  assert.equal(modeOf('review'), null);
});

test('"Build me a plan" for one tab: its first question sits at index 2, after modes and path', () => {
  for (const [mode, firstQuestion] of [['workout', 'workout.about'], ['stretch', 'stretch.schedule'], ['hiit', 'hiit.schedule']]) {
    const steps = stepsFor([mode], { [mode]: 'generate' });
    assert.equal(steps[2], firstQuestion);
    assert.equal(steps.at(-1), 'review');
  }
});
