import test from 'node:test';
import assert from 'node:assert/strict';
import { asOfToday, weekStart } from '../socialWeek.ts';

const at = (key, hour = 12) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, hour).getTime();
};
const week = (start) => ({ start, strength: 3, stretch: 1, cardio: 2, runKm: 5.2, volumeKg: 9000 });

test('weeks start on Monday, across month and year ends', () => {
  assert.equal(weekStart('2026-10-18'), '2026-10-12', 'Sunday belongs to the week before');
  assert.equal(weekStart('2026-10-12'), '2026-10-12');
  assert.equal(weekStart('2026-10-13'), '2026-10-12');
  assert.equal(weekStart('2026-11-01'), '2026-10-26');
  assert.equal(weekStart('2027-01-01'), '2026-12-28');
});

test("this week's snapshot is shown as it is", () => {
  const s = asOfToday({ week: week('2026-10-12'), streak: 4 }, at('2026-10-18'), '2026-10-18');
  assert.equal(s.week.strength, 3);
  assert.equal(s.streak, 4);
});

test("last week's snapshot means nothing yet this week", () => {
  const s = asOfToday({ week: week('2026-10-05'), streak: 4 }, at('2026-10-11'), '2026-10-12');
  assert.deepEqual(s.week, { start: '2026-10-12', strength: 0, stretch: 0, cardio: 0, runKm: 0, rideKm: 0, volumeKg: 0 });
  assert.equal(s.streak, 4, 'uploaded yesterday, so the streak can still be alive today');
});

test('a streak lapses once the last upload is older than yesterday', () => {
  assert.equal(asOfToday({ week: week('2026-10-12'), streak: 6 }, at('2026-10-16', 23), '2026-10-18').streak, 0);
  assert.equal(asOfToday({ week: week('2026-10-12'), streak: 6 }, at('2026-10-17', 0), '2026-10-18').streak, 6);
  assert.equal(asOfToday({ week: week('2026-10-12'), streak: 6 }, null, '2026-10-18').streak, 0);
});
