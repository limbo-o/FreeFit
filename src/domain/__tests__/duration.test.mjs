import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDuration } from '../dates.ts';

test('a bare number is seconds', () => {
  assert.equal(parseDuration('12'), 12);
  assert.equal(parseDuration('90'), 90);
  assert.equal(parseDuration(' 45 '), 45);
});

test('m:ss is minutes and seconds', () => {
  assert.equal(parseDuration('1:30'), 90);
  assert.equal(parseDuration('2:05'), 125);
  assert.equal(parseDuration('0:12'), 12);
  assert.equal(parseDuration('10:00'), 600);
});

test('a dot or comma reads as the separator, for keyboards without a colon', () => {
  assert.equal(parseDuration('1.30'), 90);
  assert.equal(parseDuration('1,30'), 90);
});

test('half-typed values are tolerated rather than rejected', () => {
  assert.equal(parseDuration('1:'), 60);
  assert.equal(parseDuration(':30'), 30);
});

test('nothing usable yet returns null so the stored value is left alone', () => {
  assert.equal(parseDuration(''), null);
  assert.equal(parseDuration('   '), null);
  assert.equal(parseDuration('abc'), null);
  assert.equal(parseDuration('1:ab'), null);
});
