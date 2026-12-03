import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptPoint,
  ascent,
  caloriesFor,
  formatClock,
  formatPace,
  formatSpeed,
  groupSplits,
  haversine,
  kmSplits,
  paceSecPerKm,
  rateFromPace,
  rateOf,
  recentPace,
  rideCalories,
  routeRegion,
  runCalories,
  speedKmh,
  splitAnnouncement,
  SPORTS,
  summarise,
  totalDistance,
} from '../run.ts';

// One degree of latitude is about 111.2 km, so this many degrees is one metre northwards.
const M = 1 / 111_195;

/** A straight run north at a steady pace: a fix every `every` metres. */
function straight({ metres, secPerKm, every = 10, seg = 0, startA = 0, lat = 51.5, lon = -0.12 }) {
  const pts = [];
  for (let d = 0; d <= metres; d += every) {
    const a = startA + (d / 1000) * secPerKm * 1000;
    pts.push({ lat: lat + d * M, lon, t: 1_700_000_000_000 + a, a, seg });
  }
  return pts;
}

test('haversine is right to the metre over a kilometre', () => {
  const d = haversine({ lat: 51.5, lon: -0.12 }, { lat: 51.5 + 1000 * M, lon: -0.12 });
  assert.ok(Math.abs(d - 1000) < 1, `${d}`);
});

test('a steady 5 km at 5:00 /km', () => {
  const pts = straight({ metres: 5000, secPerKm: 300 });
  const s = summarise(pts, pts[pts.length - 1].a);
  assert.ok(Math.abs(s.distanceM - 5000) < 5);
  assert.equal(formatPace(s.paceSecPerKm), '5:00');
  assert.deepEqual(s.splits, [300, 300, 300, 300, 300]);
});

test('splits follow the pace of each kilometre, and a part kilometre is not a split', () => {
  const first = straight({ metres: 1000, secPerKm: 360 });
  const second = straight({ metres: 1500, secPerKm: 300, startA: 360_000, lat: 51.5 + 1000 * M }).slice(1);
  assert.deepEqual(kmSplits([...first, ...second]), [360, 300]);
});

test('a pause neither adds distance nor time: walking back while paused is not the run', () => {
  const out = straight({ metres: 1000, secPerKm: 300, seg: 0 });
  // Paused, walked 500 m back south, resumed: a new segment that starts where they now are.
  const back = straight({ metres: 1000, secPerKm: 300, seg: 1, startA: 300_000, lat: 51.5 + 500 * M });
  const all = [...out, ...back.map((p) => ({ ...p, t: p.t + 600_000 }))];
  assert.ok(Math.abs(totalDistance(all) - 2000) < 5, `${totalDistance(all)}`);
  assert.deepEqual(kmSplits(all), [300, 300]);
});

test('GPS jumps and vague fixes are dropped', () => {
  const p = { lat: 51.5, lon: -0.12, t: 0, a: 0, seg: 0 };
  assert.equal(acceptPoint(null, { ...p, acc: 80 }), false, 'too vague');
  assert.equal(acceptPoint(null, { ...p, acc: 8 }), true);
  assert.equal(acceptPoint(p, { ...p, lat: p.lat + 200 * M, t: 5000 }), false, '200 m in 5 s');
  assert.equal(acceptPoint(p, { ...p, lat: p.lat + 15 * M, t: 5000 }), true, '15 m in 5 s');
  assert.equal(acceptPoint(p, { ...p, t: 0 }), false, 'out of order');
  assert.equal(acceptPoint(p, { ...p, lat: p.lat + 500 * M, t: 5000, seg: 1 }), true, 'a new segment starts wherever it is');
});

test('current pace is the last half minute, not the whole run', () => {
  const slow = straight({ metres: 1000, secPerKm: 420 });
  const fast = straight({ metres: 300, secPerKm: 240, startA: 420_000, lat: 51.5 + 1000 * M }).slice(1);
  const pace = recentPace([...slow, ...fast]);
  assert.ok(Math.abs(pace - 240) < 10, `${pace}`);
});

test('pace and clock formatting', () => {
  assert.equal(paceSecPerKm(0, 60_000), 0);
  assert.equal(formatPace(0), '–:––');
  assert.equal(formatPace(331.6), '5:32');
  assert.equal(formatClock(1_661_000), '27:41');
  assert.equal(formatClock(3_723_000), '1:02:03');
});

test('climb ignores GPS altitude wobble but counts a real hill', () => {
  const flat = Array.from({ length: 40 }, (_, i) => ({ lat: 0, lon: 0, t: i, a: i, seg: 0, alt: 10 + (i % 2 ? 1.5 : -1.5) }));
  assert.equal(ascent(flat), 0);
  const hill = Array.from({ length: 40 }, (_, i) => ({ lat: 0, lon: 0, t: i, a: i, seg: 0, alt: 10 + i }));
  assert.ok(ascent(hill) >= 30, `${ascent(hill)}`);
});

test('calories need a body weight', () => {
  assert.equal(runCalories(5000, 70), 350);
  assert.equal(runCalories(5000, null), null);
});

test('the kilometre announcement reads naturally', () => {
  assert.equal(splitAnnouncement(1, 332_000, 332), '1 kilometre. Time, 5 minutes 32 seconds. That kilometre, 5 32.');
  assert.match(splitAnnouncement(12, 3_900_000, 301), /^12 kilometres\. Time, 1 hour 5 minutes\. That kilometre, 5 01\.$/);
});

test('a route region frames every point', () => {
  const r = routeRegion([{ lat: 51.5, lon: -0.12 }, { lat: 51.51, lon: -0.1 }]);
  assert.ok(r.latitudeDelta >= 0.01 && r.longitudeDelta >= 0.02);
  assert.equal(routeRegion([]), null);
});

test('a ride keeps fixes a run would throw away as GPS jumps', () => {
  // 15 m/s is 54 km/h: a quick descent on a bike, impossible on foot.
  const a = { lat: 51.5, lon: -0.12, t: 0, a: 0, seg: 0 };
  const b = { lat: 51.5 + 15 * M, lon: -0.12, t: 1000, a: 1000, seg: 0 };
  assert.equal(acceptPoint(a, b), false, 'a run');
  assert.equal(acceptPoint(a, b, SPORTS.ride.maxSpeedMs), true, 'a ride');
  const car = { ...b, lat: 51.5 + 40 * M };
  assert.equal(acceptPoint(a, car, SPORTS.ride.maxSpeedMs), false, '144 km/h is not a bike');
});

test('a ride is shown as speed, a run as pace', () => {
  assert.ok(Math.abs(speedKmh(20_000, 3_600_000) - 20) < 1e-9);
  assert.deepEqual(rateOf('ride', 20_000, 3_600_000), { value: '20.0', unit: 'km/h' });
  assert.deepEqual(rateOf('run', 5000, 1_500_000), { value: '5:00', unit: '/km' });
  assert.deepEqual(rateOf('ride', 5, 1000), { value: '–', unit: 'km/h' }, 'no speed before there is distance');
  assert.deepEqual(rateFromPace('ride', 180), { value: '20.0', unit: 'km/h' });
  assert.deepEqual(rateFromPace('ride', 0), { value: '–', unit: 'km/h' });
  assert.equal(formatSpeed(0), '–');
});

test("a ride's kilometre splits are shown in fives, a part five left out", () => {
  const perKm = [170, 175, 180, 185, 190, 160, 160, 160, 160, 160, 200, 200];
  assert.deepEqual(groupSplits(perKm, 5), [900, 800]);
  assert.deepEqual(groupSplits(perKm, 1), perKm);
  assert.deepEqual(groupSplits([170, 180], 5), []);
});

test('ride calories follow speed, not just distance', () => {
  // An hour at 20 km/h is 8 METs: 8 x 70 kg.
  assert.equal(rideCalories(20_000, 3_600_000, 70), 560);
  // The same 20 km dawdled over two hours: half the burn per hour, twice the hours.
  assert.equal(rideCalories(20_000, 7_200_000, 70), 560);
  assert.equal(rideCalories(30_000, 3_600_000, 70), 840);
  assert.equal(rideCalories(20_000, 3_600_000, null), null);
  assert.equal(caloriesFor('run', 5000, 1_500_000, 70), 350);
  assert.equal(caloriesFor('ride', 20_000, 3_600_000, 70), 560);
});

test('the ride announcement gives the speed of the last five kilometres', () => {
  assert.equal(
    splitAnnouncement(10, 1_800_000, 900, 'ride'),
    '10 kilometres. Time, 30 minutes 0 seconds. Last 5 kilometres, 20.0 kilometres an hour.',
  );
  assert.match(splitAnnouncement(1, 300_000, 300), /That kilometre, 5 00\.$/, 'runs are unchanged');
});
