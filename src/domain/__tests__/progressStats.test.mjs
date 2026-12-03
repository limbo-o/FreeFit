import test from 'node:test';
import assert from 'node:assert/strict';
import { dayTicks, estimateOneRepMax, seriesFor, sessionPoint, trend } from '../progressStats.ts';

const S = (weight, reps, done = true) => ({ weight, reps, done });

test('the best set is the heaviest, with reps breaking a tie', () => {
  const p = sessionPoint({ date: '2026-09-01', sets: [S(60, 10), S(70, 5), S(70, 8)] });
  assert.equal(p.weight, 70);
  assert.equal(p.reps, 8);
});

test('un-ticked sets and zero-rep sets are ignored', () => {
  const p = sessionPoint({ date: '2026-09-01', sets: [S(100, 5, false), S(60, 0), S(60, 10)] });
  assert.equal(p.weight, 60);
  assert.equal(p.volume, 600);
});

test('a session with nothing ticked has no point at all', () => {
  assert.equal(sessionPoint({ date: '2026-09-01', sets: [S(60, 10, false)] }), null);
  assert.equal(sessionPoint({ date: '2026-09-01', sets: [] }), null);
});

test('bodyweight sessions are measured in reps, not kg × reps', () => {
  const p = sessionPoint({ date: '2026-09-01', sets: [S(0, 12), S(0, 10)] });
  assert.equal(p.volume, 22);
  assert.equal(p.oneRepMax, 0);
});

test('a weighted set makes the whole session count as weighted volume', () => {
  const p = sessionPoint({ date: '2026-09-01', sets: [S(0, 10), S(5, 10)] });
  assert.equal(p.volume, 50);
});

test('Epley 1RM: 100 kg × 10 ≈ 133.33, single reps are the weight itself', () => {
  assert.equal(estimateOneRepMax(100, 10), 133.33);
  assert.equal(estimateOneRepMax(100, 1), 103.33);
  assert.equal(estimateOneRepMax(0, 10), 0);
});

test('a series is oldest first and drops empty sessions', () => {
  const s = seriesFor([
    { date: '2026-09-10', sets: [S(62.5, 8)] },
    { date: '2026-09-03', sets: [S(60, 8, false)] },
    { date: '2026-09-01', sets: [S(60, 8)] },
  ]);
  assert.deepEqual(s.map((p) => p.date), ['2026-09-01', '2026-09-10']);
});

test('trend compares the ends of the series', () => {
  assert.deepEqual(trend([60, 62.5, 65]), { first: 60, last: 65, change: 5, percent: 8 });
  assert.deepEqual(trend([]), { first: 0, last: 0, change: 0, percent: 0 });
  assert.equal(trend([50]).change, 0);
});

test('day ticks: a week or less is marked day by day, with the weekday', () => {
  const t = dayTicks(Date.parse('2026-10-16'), Date.parse('2026-10-18'));
  assert.deepEqual(t.map((x) => x.label), ['Fri 16', 'Sat 17', 'Sun 18']);
});

test('day ticks: a longer span steps further apart and never crowds past the limit', () => {
  const t = dayTicks(Date.parse('2026-08-01'), Date.parse('2026-10-18'), 5);
  assert.ok(t.length <= 5 && t.length >= 2, `${t.length} ticks`);
  assert.match(t[0].label, /^1 Aug$/);
  for (const x of t) assert.match(x.label, /^\d{1,2} [A-Z][a-z]{2}$/);
});

test('day ticks: one day is one tick, and nothing to show is no ticks', () => {
  assert.deepEqual(dayTicks(Date.parse('2026-10-16'), Date.parse('2026-10-16')).map((x) => x.label), ['Fri 16']);
  assert.deepEqual(dayTicks(Infinity, -Infinity), []);
});
