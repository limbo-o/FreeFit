import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultTimed, measureFor, timePresets, timeStep } from '../measure.ts';

test('cardio is timed, whatever it is called', () => {
  for (const name of ['Running', 'Cycling', 'Rowing Machine', 'Stair Climber']) assert.equal(measureFor(name, 'Cardio'), 'time');
});

test('holds are timed, wherever they are filed', () => {
  assert.equal(measureFor('Plank', 'Abs'), 'time');
  assert.equal(measureFor('Side Plank', 'Abs'), 'time');
  assert.equal(measureFor('Wall Sit', 'Legs'), 'time');
  assert.equal(measureFor('Dead Hang', 'Back'), 'time');
  assert.equal(measureFor('Hollow Body Hold', 'Abs'), 'time');
});

test('everything else is counted', () => {
  for (const [name, category] of [['Flat Barbell Bench Press', 'Chest'], ['Mountain Climber', 'Abs'], ['Dead Bug', 'Abs'], ['Pull Up', 'Back']]) {
    assert.equal(measureFor(name, category), 'reps', name);
  }
});

test('a new timed exercise starts as one cardio session or three short holds', () => {
  assert.deepEqual(defaultTimed('Cardio'), { sets: 1, seconds: 1200 });
  assert.deepEqual(defaultTimed('Abs'), { sets: 3, seconds: 30 });
});

test('the step grows with the time, so a run moves in minutes and a hold in seconds', () => {
  assert.equal(timeStep(30), 5);
  assert.equal(timeStep(90), 15);
  assert.equal(timeStep(1200), 60);
});

test('presets match the kind of time', () => {
  assert.deepEqual(timePresets(30, 'Abs'), [30, 45, 60, 90]);
  assert.deepEqual(timePresets(1200, 'Cardio'), [600, 1200, 1800, 2700]);
});
