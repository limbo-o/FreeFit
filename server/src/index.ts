/**
 * FreeFit social: usernames, friends, and the weekly numbers friends share.
 *
 * There is no login. On first use a phone registers and is handed a random key, which it keeps;
 * the server stores only the key's SHA-256, so a leaked database can't be used to act as anyone.
 * Everything a person shares is the profile below and the stats snapshot their phone uploads,
 * and only accepted friends can read the snapshot. DELETE /v1/me removes the lot.
 */

export interface Env {
  DB: D1Database;
}

type User = { id: string; username: string; display_name: string; stats: string | null; stats_at: number | null };

const USERNAME = /^[a-z0-9_.]{3,20}$/;
const MAX_NAME = 30;
const MAX_STATS_BYTES = 4096;
const MAX_FRIENDS = 200;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' },
  });
const fail = (status: number, error: string) => json({ error }, status);

function randomKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const cleanName = (raw: unknown) => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '');
const cleanUsername = (raw: unknown) => (typeof raw === 'string' ? raw.trim().toLowerCase() : '');

async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const value = await req.json();
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function authed(req: Request, env: Env): Promise<User | null> {
  const header = req.headers.get('authorization') ?? '';
  const key = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!key) return null;
  return env.DB.prepare('SELECT id, username, display_name, stats, stats_at FROM users WHERE key_hash = ?').bind(await sha256(key)).first<User>();
}

/** What anyone may see of a person: their names. Stats are added only for friends. */
const profile = (u: User, withStats: boolean) => ({
  id: u.id,
  username: u.username,
  displayName: u.display_name,
  ...(withStats ? { stats: u.stats ? JSON.parse(u.stats) : null, statsAt: u.stats_at } : {}),
});

async function register(req: Request, env: Env) {
  const b = await body(req);
  const username = cleanUsername(b.username);
  const displayName = cleanName(b.displayName) || username;
  if (!USERNAME.test(username)) return fail(400, 'username must be 3-20 letters, numbers, _ or .');
  const taken = await env.DB.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first();
  if (taken) return fail(409, 'username taken');
  const id = crypto.randomUUID();
  const key = randomKey();
  await env.DB.prepare('INSERT INTO users (id, username, display_name, key_hash, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, username, displayName, await sha256(key), Date.now())
    .run();
  return json({ id, username, displayName, key }, 201);
}

async function updateMe(req: Request, env: Env, me: User) {
  const b = await body(req);
  if (b.username !== undefined) {
    const username = cleanUsername(b.username);
    if (!USERNAME.test(username)) return fail(400, 'username must be 3-20 letters, numbers, _ or .');
    if (username !== me.username.toLowerCase()) {
      const taken = await env.DB.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first();
      if (taken) return fail(409, 'username taken');
    }
    await env.DB.prepare('UPDATE users SET username = ? WHERE id = ?').bind(username, me.id).run();
  }
  if (b.displayName !== undefined) {
    const name = cleanName(b.displayName);
    if (!name) return fail(400, 'name required');
    await env.DB.prepare('UPDATE users SET display_name = ? WHERE id = ?').bind(name, me.id).run();
  }
  const fresh = await env.DB.prepare('SELECT id, username, display_name, stats, stats_at FROM users WHERE id = ?').bind(me.id).first<User>();
  return json(profile(fresh!, true));
}

async function putStats(req: Request, env: Env, me: User) {
  const text = await req.text();
  if (text.length > MAX_STATS_BYTES) return fail(413, 'stats too large');
  let stats: unknown;
  try {
    stats = JSON.parse(text);
  } catch {
    return fail(400, 'stats must be JSON');
  }
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) return fail(400, 'stats must be an object');
  await env.DB.prepare('UPDATE users SET stats = ?, stats_at = ? WHERE id = ?').bind(JSON.stringify(stats), Date.now(), me.id).run();
  return json({ ok: true });
}

async function listFriends(env: Env, me: User) {
  const rows = await env.DB.prepare(
    `SELECT f.requester, f.addressee, f.status, u.id, u.username, u.display_name, u.stats, u.stats_at
       FROM friends f
       JOIN users u ON u.id = CASE WHEN f.requester = ?1 THEN f.addressee ELSE f.requester END
      WHERE f.requester = ?1 OR f.addressee = ?1
      ORDER BY u.display_name COLLATE NOCASE`,
  )
    .bind(me.id)
    .all<User & { requester: string; addressee: string; status: string }>();
  const friends = [];
  const incoming = [];
  const outgoing = [];
  for (const r of rows.results ?? []) {
    if (r.status === 'accepted') friends.push(profile(r, true));
    else if (r.addressee === me.id) incoming.push(profile(r, false));
    else outgoing.push(profile(r, false));
  }
  return json({ friends, incoming, outgoing });
}

async function addFriend(req: Request, env: Env, me: User) {
  const username = cleanUsername((await body(req)).username);
  const them = await env.DB.prepare('SELECT id, username, display_name, stats, stats_at FROM users WHERE username = ?').bind(username).first<User>();
  if (!them) return fail(404, 'no one has that username');
  if (them.id === me.id) return fail(400, "that's you");
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM friends WHERE requester = ?1 OR addressee = ?1').bind(me.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_FRIENDS) return fail(429, 'friend limit reached');
  const existing = await env.DB.prepare('SELECT requester, status FROM friends WHERE (requester = ?1 AND addressee = ?2) OR (requester = ?2 AND addressee = ?1)')
    .bind(me.id, them.id)
    .first<{ requester: string; status: string }>();
  if (existing?.status === 'accepted') return json({ status: 'friends', friend: profile(them, true) });
  // They already asked: asking back is accepting.
  if (existing && existing.requester === them.id) {
    await env.DB.prepare("UPDATE friends SET status = 'accepted' WHERE requester = ? AND addressee = ?").bind(them.id, me.id).run();
    return json({ status: 'friends', friend: profile(them, true) });
  }
  if (!existing) {
    await env.DB.prepare("INSERT INTO friends (requester, addressee, status, created_at) VALUES (?, ?, 'pending', ?)").bind(me.id, them.id, Date.now()).run();
  }
  return json({ status: 'requested', friend: profile(them, false) }, 201);
}

async function accept(env: Env, me: User, otherId: string) {
  const res = await env.DB.prepare("UPDATE friends SET status = 'accepted' WHERE requester = ? AND addressee = ? AND status = 'pending'").bind(otherId, me.id).run();
  return res.meta.changes ? json({ ok: true }) : fail(404, 'no request from them');
}

/** Decline a request, cancel one, or unfriend: the link goes either way. */
async function remove(env: Env, me: User, otherId: string) {
  await env.DB.prepare('DELETE FROM friends WHERE (requester = ?1 AND addressee = ?2) OR (requester = ?2 AND addressee = ?1)').bind(me.id, otherId).run();
  return json({ ok: true });
}

async function deleteMe(env: Env, me: User) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM friends WHERE requester = ?1 OR addressee = ?1').bind(me.id),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(me.id),
  ]);
  return json({ ok: true });
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method;
  if (method === 'OPTIONS') {
    return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE' } });
  }
  if (method === 'GET' && path === '/v1/health') return json({ ok: true });
  if (method === 'POST' && path === '/v1/register') return register(req, env);
  if (method === 'GET' && path === '/v1/available') {
    const username = cleanUsername(url.searchParams.get('username'));
    if (!USERNAME.test(username)) return json({ available: false, reason: 'invalid' });
    const taken = await env.DB.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first();
    return json({ available: !taken });
  }

  const me = await authed(req, env);
  if (!me) return fail(401, 'unknown key');
  if (method === 'GET' && path === '/v1/me') return json(profile(me, true));
  if (method === 'PATCH' && path === '/v1/me') return updateMe(req, env, me);
  if (method === 'DELETE' && path === '/v1/me') return deleteMe(env, me);
  if (method === 'PUT' && path === '/v1/me/stats') return putStats(req, env, me);
  if (method === 'GET' && path === '/v1/friends') return listFriends(env, me);
  if (method === 'POST' && path === '/v1/friends') return addFriend(req, env, me);
  const m = path.match(/^\/v1\/friends\/([0-9a-f-]{36})(\/accept)?$/);
  if (m && method === 'POST' && m[2]) return accept(env, me, m[1]);
  if (m && method === 'DELETE' && !m[2]) return remove(env, me, m[1]);
  return fail(404, 'not found');
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await handle(req, env);
    } catch {
      return fail(500, 'something went wrong');
    }
  },
};
