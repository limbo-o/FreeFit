import Constants from 'expo-constants';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { getSetting, setSetting } from '../db/repo/settings';
import { sharedStats, type SharedStats } from '../db/repo/socialStats';

/**
 * The phone's side of FreeFit social (the server is in /server). No login: the first time the
 * Friends screen is used the phone registers its username and is handed a key, kept in the
 * keychain. Everything else about the person, their name included, also lives here locally, so
 * the screen works even when the server can't be reached.
 */

const KEY_STORE = 'freefit_social_key';
const NAME = 'social_name';
const USERNAME = 'social_username';
const ID = 'social_id';
const SYNCED = 'social_synced_at';

/** The server's address: the app config's `socialApi`, or a local one while developing. */
export function apiBase(): string | null {
  const configured = (Constants.expoConfig?.extra as { socialApi?: string } | undefined)?.socialApi;
  if (configured) return configured.replace(/\/+$/, '');
  return __DEV__ ? 'http://127.0.0.1:8787' : null;
}

export type Friend = { id: string; username: string; displayName: string; stats?: SharedStats | null; statsAt?: number | null };
export type FriendLists = { friends: Friend[]; incoming: Friend[]; outgoing: Friend[] };

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
  const base = apiBase();
  if (!base) throw new ApiError('Friends are not switched on in this build yet.', 0);
  const key = auth ? await SecureStore.getItemAsync(KEY_STORE) : null;
  let res: Response;
  try {
    res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach FreeFit right now. Check your connection.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong.', res.status);
  return data;
}

// --- who this phone is --------------------------------------------------------------------------

/** A starting username nobody chose: "athlete" and four digits. */
const suggestedUsername = () => `athlete${Math.floor(1000 + Math.random() * 9000)}`;

/** `named` is false while the name is still the default one; `id` is empty until registered. */
export type Me = { id: string; name: string; named: boolean; username: string; registered: boolean };

/** Who this phone is, read only (safe during render); the username is empty until `localMe`. */
export function readMe(): Me {
  const name = getSetting(NAME);
  const id = getSetting(ID) ?? '';
  return { id, name: name || 'FreeFit athlete', named: !!name, username: getSetting(USERNAME) ?? '', registered: !!id };
}

/** Who this phone is, picking a starting username the first time. */
export function localMe(): Me {
  if (!getSetting(USERNAME)) setSetting(USERNAME, suggestedUsername());
  return readMe();
}

/** Make sure this phone has a profile on the server; throws an ApiError saying why when it can't. */
export async function ensureRegistered(): Promise<void> {
  if (getSetting(ID) && (await SecureStore.getItemAsync(KEY_STORE))) return;
  const me = localMe();
  // A suggested name may already be taken: try a few fresh ones before giving up.
  for (let attempt = 0; attempt < 5; attempt++) {
    const username = attempt === 0 ? me.username : suggestedUsername();
    try {
      const res = await call<{ id: string; key: string; username: string }>('POST', '/v1/register', { username, displayName: me.name }, false);
      await SecureStore.setItemAsync(KEY_STORE, res.key);
      setSetting(ID, res.id);
      setSetting(USERNAME, res.username);
      return;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) continue;
      throw e;
    }
  }
  throw new ApiError('Every username tried was taken. Try again.', 409);
}

export async function setName(name: string) {
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, 30);
  if (!clean) return;
  setSetting(NAME, clean);
  if (getSetting(ID)) await call('PATCH', '/v1/me', { displayName: clean });
}

/** Change the username; throws ApiError (409 when taken, 400 when not allowed). */
export async function setUsername(raw: string) {
  const username = raw.trim().toLowerCase().replace(/^@/, '');
  if (!/^[a-z0-9_.]{3,20}$/.test(username)) throw new ApiError('Use 3 to 20 letters, numbers, _ or .', 400);
  if (getSetting(ID)) await call('PATCH', '/v1/me', { username });
  setSetting(USERNAME, username);
}

// --- friends ------------------------------------------------------------------------------------

export const listFriends = () => call<FriendLists>('GET', '/v1/friends');
export const addFriend = (username: string) =>
  call<{ status: 'requested' | 'friends'; friend: Friend }>('POST', '/v1/friends', { username: username.trim().toLowerCase().replace(/^@/, '') });
export const acceptFriend = (id: string) => call('POST', `/v1/friends/${id}/accept`);
export const removeFriend = (id: string) => call('DELETE', `/v1/friends/${id}`);

/** Upload this week's numbers so friends see them. Cheap (well under 1 KB). */
export async function syncStats(): Promise<void> {
  if (!getSetting(ID)) return;
  await call('PUT', '/v1/me/stats', sharedStats());
  setSetting(SYNCED, String(Date.now()));
}

const RESYNC_MS = 15 * 60_000;

/**
 * Keep friends' view current without anyone opening Friends: upload when the app is put away
 * (a session has usually just been logged) and when it comes back after a while. Does nothing
 * until this phone has a profile.
 */
export function startStatsSync() {
  AppState.addEventListener('change', (state) => {
    if (!getSetting(ID)) return;
    const stale = Date.now() - Number(getSetting(SYNCED) ?? 0) > RESYNC_MS;
    if (state === 'background' || (state === 'active' && stale)) void syncStats().catch(() => {});
  });
}

/** Delete the profile from the server and forget the key; the training on the phone is untouched. */
export async function deleteProfile() {
  if (getSetting(ID)) await call('DELETE', '/v1/me');
  await SecureStore.deleteItemAsync(KEY_STORE);
  setSetting(ID, '');
}
