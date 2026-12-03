import test from 'node:test';
import assert from 'node:assert/strict';
import { isOnScreen, nextTip, parseSeen, placeTip, serialiseSeen, TIP_ORDER, tipText } from '../tips.ts';

const screen = { width: 402, height: 874 };

test('the first unseen tip whose control is on screen wins', () => {
  assert.equal(nextTip(new Set(), new Set(['timer', 'tick'])), 'tick');
  assert.equal(nextTip(new Set(['tick']), new Set(['timer', 'tick'])), 'timer');
  assert.equal(nextTip(new Set(['tick', 'timer']), new Set(['timer', 'tick'])), null);
});

test('a tip whose control is not on screen waits rather than blocking the rest', () => {
  assert.equal(nextTip(new Set(), new Set(['calendar'])), 'calendar');
});

test('seen tips survive a round trip, and ids from another version are dropped', () => {
  const seen = parseSeen('timer,tick,somethingOld');
  assert.deepEqual([...seen].sort(), ['tick', 'timer']);
  assert.equal(serialiseSeen(seen), 'tick,timer');
  assert.equal(parseSeen(null).size, 0);
});

test('every tip has words and no em dash', () => {
  for (const id of TIP_ORDER) {
    assert.ok(tipText(id).length > 10, id);
    assert.ok(!tipText(id).includes('\u2014'), id);
  }
});

test('a control near the top gets its tip underneath, one near the bottom above', () => {
  const top = placeTip({ x: 350, y: 60, width: 40, height: 40 }, screen, 300);
  assert.equal(top.below, true);
  assert.ok(top.bubbleTop > 100);
  const low = placeTip({ x: 20, y: 700, width: 360, height: 60 }, screen, 300);
  assert.equal(low.below, false);
  assert.ok(low.bubbleBottom > 100);
});

test('the bubble never leaves the screen, even for a control in the corner', () => {
  const corner = placeTip({ x: 370, y: 60, width: 30, height: 30 }, screen, 300);
  assert.ok(corner.bubbleLeft >= 16);
  assert.ok(corner.bubbleLeft + corner.bubbleWidth <= screen.width - 16);
  assert.ok(corner.arrowLeft + 32 <= screen.width - 16);
});

test('controls under the status bar or behind the tab bar are not on screen', () => {
  assert.equal(isOnScreen({ x: 10, y: 10, width: 40, height: 20 }, screen), false);
  assert.equal(isOnScreen({ x: 10, y: 820, width: 40, height: 40 }, screen), false);
  assert.equal(isOnScreen({ x: 10, y: 300, width: 40, height: 40 }, screen), true);
  assert.equal(isOnScreen({ x: 10, y: 300, width: 0, height: 0 }, screen), false);
});
