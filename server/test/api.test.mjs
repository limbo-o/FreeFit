// End-to-end tests against a running server: `npm run dev` in one terminal, `npm test` in another.
import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.FREEFIT_API ?? 'http://127.0.0.1:8787';
const run = Math.random().toString(36).slice(2, 7);

async function call(method, path, { key, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const register = async (name) => (await call('POST', '/v1/register', { body: { username: `${name}_${run}`, displayName: name } })).body;

test('register hands back a key once; names are checked and unique', async () => {
  const a = await register('alex');
  assert.match(a.key, /^[A-Za-z0-9_-]{40,}$/);
  assert.equal((await call('POST', '/v1/register', { body: { username: `alex_${run}` } })).status, 409);
  assert.equal((await call('POST', '/v1/register', { body: { username: 'no' } })).status, 400);
  assert.equal((await call('POST', '/v1/register', { body: { username: 'bad name!' } })).status, 400);
  assert.equal((await call('GET', `/v1/available?username=ALEX_${run}`)).body.available, false, 'case-insensitive');
});

test('nothing works without the key, and a wrong key is nobody', async () => {
  assert.equal((await call('GET', '/v1/me')).status, 401);
  assert.equal((await call('GET', '/v1/me', { key: 'nope' })).status, 401);
});

test('a friendship needs both sides, and only friends see stats', async () => {
  const a = await register('ann');
  const b = await register('ben');
  await call('PUT', '/v1/me/stats', { key: b.key, body: { week: { workouts: 3 } } });

  const req = await call('POST', '/v1/friends', { key: a.key, body: { username: `ben_${run}` } });
  assert.equal(req.status, 201);
  assert.equal(req.body.status, 'requested');
  assert.equal(req.body.friend.stats, undefined, 'no stats before they accept');

  const annSees = (await call('GET', '/v1/friends', { key: a.key })).body;
  assert.equal(annSees.outgoing.length, 1);
  assert.equal(annSees.friends.length, 0);
  const benSees = (await call('GET', '/v1/friends', { key: b.key })).body;
  assert.equal(benSees.incoming[0].username, `ann_${run}`);

  assert.equal((await call('POST', `/v1/friends/${a.id}/accept`, { key: b.key })).status, 200);
  const after = (await call('GET', '/v1/friends', { key: a.key })).body;
  assert.equal(after.friends[0].stats.week.workouts, 3);
});

test('asking someone who already asked you makes you friends', async () => {
  const a = await register('cal');
  const b = await register('dee');
  await call('POST', '/v1/friends', { key: a.key, body: { username: `dee_${run}` } });
  const back = await call('POST', '/v1/friends', { key: b.key, body: { username: `cal_${run}` } });
  assert.equal(back.body.status, 'friends');
});

test("you can't friend yourself or someone who doesn't exist", async () => {
  const a = await register('eve');
  assert.equal((await call('POST', '/v1/friends', { key: a.key, body: { username: `eve_${run}` } })).status, 400);
  assert.equal((await call('POST', '/v1/friends', { key: a.key, body: { username: 'nobody_here_x' } })).status, 404);
});

test('renaming, stats limits, unfriending and deleting', async () => {
  const a = await register('fay');
  const b = await register('gus');
  const renamed = await call('PATCH', '/v1/me', { key: a.key, body: { displayName: '  Fay   Runner ', username: `fay2_${run}` } });
  assert.equal(renamed.body.displayName, 'Fay Runner');
  assert.equal(renamed.body.username, `fay2_${run}`);
  assert.equal((await call('PATCH', '/v1/me', { key: a.key, body: { username: `gus_${run}` } })).status, 409);
  assert.equal((await call('PUT', '/v1/me/stats', { key: a.key, body: 'x'.repeat(5000) })).status, 413);
  assert.equal((await call('PUT', '/v1/me/stats', { key: a.key, body: '[1,2]' })).status, 400);

  await call('POST', '/v1/friends', { key: a.key, body: { username: `gus_${run}` } });
  await call('POST', `/v1/friends/${a.id}/accept`, { key: b.key });
  await call('DELETE', `/v1/friends/${b.id}`, { key: a.key });
  assert.equal((await call('GET', '/v1/friends', { key: b.key })).body.friends.length, 0);

  assert.equal((await call('DELETE', '/v1/me', { key: a.key })).status, 200);
  assert.equal((await call('GET', '/v1/me', { key: a.key })).status, 401, 'gone for good');
  assert.equal((await call('GET', `/v1/available?username=fay2_${run}`)).body.available, true);
});
