import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parseCsvRecords, toCsv } from '../csv.ts';

test('plain fields are written bare and read back', () => {
  const rows = [['a', 'b'], ['1', '2']];
  assert.equal(toCsv(rows), 'a,b\r\n1,2');
  assert.deepEqual(parseCsv(toCsv(rows)), rows);
});

test('commas, quotes and newlines survive a round trip', () => {
  const rows = [['name', 'note'], ['Bench, wide', 'He said "go"'], ['Two\nlines', 'plain']];
  assert.deepEqual(parseCsv(toCsv(rows)), rows);
});

test('a quoted field keeps its doubled quotes as one', () => {
  assert.deepEqual(parseCsv('a,"say ""hi""",c'), [['a', 'say "hi"', 'c']]);
});

test('both CRLF and LF line endings parse', () => {
  assert.deepEqual(parseCsv('a,b\r\n1,2\r\n'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv('a,b\n1,2\n'), [['a', 'b'], ['1', '2']]);
});

test('a byte-order mark from a spreadsheet is ignored', () => {
  assert.deepEqual(parseCsv('﻿a,b\n1,2'), [['a', 'b'], ['1', '2']]);
});

test('empty fields are kept, empty input gives nothing', () => {
  assert.deepEqual(parseCsv('a,,c'), [['a', '', 'c']]);
  assert.deepEqual(parseCsv(''), []);
  assert.deepEqual(parseCsv('\n'), []);
});

test('records are keyed by the header, missing columns read as empty', () => {
  const records = parseCsvRecords('record,name,reps\nexercise,Dips,\nexercise,Curl');
  assert.deepEqual(records, [
    { record: 'exercise', name: 'Dips', reps: '' },
    { record: 'exercise', name: 'Curl', reps: '' },
  ]);
});
