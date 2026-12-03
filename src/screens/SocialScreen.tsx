import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { IconButton } from '../components/IconButton';
import { confirm, showMenu } from '../components/menu';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLiveQuery } from '../db/live';
import { sharedStats, type SharedStats } from '../db/repo/socialStats';
import { relativeLabel, toDateKey, todayKey } from '../domain/dates';
import { asOfToday } from '../domain/socialWeek';
import type { RootScreenProps } from '../navigation/types';
import {
  acceptFriend,
  addFriend,
  ApiError,
  deleteProfile,
  ensureRegistered,
  listFriends,
  localMe,
  readMe,
  removeFriend,
  setName,
  setUsername,
  syncStats,
  type Friend,
  type FriendLists,
} from '../social/api';
import { colors, radius, spacing } from '../theme';

const POLL_MS = 20_000;
const PALETTE = ['#0A84FF', '#30D158', '#FF9F0A', '#BF5AF2', '#FF375F', '#40C8C8', '#5E5CE6'];
const colourFor = (key: string) => PALETTE[[...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length];
const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

function Avatar({ name, seed, size = 44 }: { name: string; seed: string; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: colourFor(seed) }]}>
      <Text style={[styles.avatarText, { fontSize: size * 0.38 }]}>{initials(name)}</Text>
    </View>
  );
}

function Tiles({ stats }: { stats: SharedStats | null | undefined }) {
  if (!stats?.week) return <Text style={styles.muted}>No numbers shared yet.</Text>;
  const workouts = stats.week.strength + stats.week.stretch + stats.week.cardio;
  const tiles = [
    { label: 'This week', value: String(workouts), unit: workouts === 1 ? 'session' : 'sessions' },
    { label: 'Streak', value: String(stats.streak ?? 0), unit: (stats.streak ?? 0) === 1 ? 'day' : 'days' },
    { label: 'Lifted', value: stats.week.volumeKg >= 1000 ? (stats.week.volumeKg / 1000).toFixed(1) : String(stats.week.volumeKg), unit: stats.week.volumeKg >= 1000 ? 't' : 'kg' },
    { label: 'Run', value: stats.week.runKm.toFixed(1), unit: 'km' },
  ];
  const rideKm = stats.week.rideKm ?? 0;
  return (
    <>
      <View style={styles.tiles}>
        {tiles.map((t) => (
          <View key={t.label} style={styles.tile}>
            <Text style={styles.tileValue}>
              {t.value}
              <Text style={styles.tileUnit}> {t.unit}</Text>
            </Text>
            <Text style={styles.tileLabel}>{t.label}</Text>
          </View>
        ))}
      </View>
      {rideKm > 0 ? (
        <View style={styles.rideLine}>
          <Ionicons name="bicycle" size={16} color={colors.textMuted} />
          <Text style={styles.muted}>{`Rode ${rideKm.toFixed(1)}\u00a0km this week`}</Text>
        </View>
      ) : null}
    </>
  );
}

/**
 * Friends: your profile (a name and a username, no login), your week, and the people you have
 * added with theirs. Everything shown about you here is all that is ever shared.
 */
export function SocialScreen({ navigation }: RootScreenProps<'Social'>) {
  const me = useLiveQuery(() => readMe());
  const mine = useLiveQuery(() => sharedStats());
  const [lists, setLists] = useState<FriendLists | null>(null);
  // Something to say instead of the lists: a problem to retry, or a deleted profile to start again.
  const [notice, setNotice] = useState<{ text: string; deleted?: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<'name' | 'username' | null>(null);
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await ensureRegistered();
      await syncStats();
      setLists(await listFriends());
      setNotice(null);
    } catch (e) {
      setNotice({ text: e instanceof Error ? e.message : 'Something went wrong.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    localMe();
    void refresh();
    // Requests and friends' numbers arrive while the screen is open, without pulling to refresh.
    const poll = setInterval(() => void listFriends().then(setLists, () => {}), POLL_MS);
    return () => clearInterval(poll);
  }, [refresh]);

  const startEdit = (what: 'name' | 'username') => {
    // A default name is replaced rather than edited.
    setDraft(what === 'name' ? (me.named ? me.name : '') : me.username);
    setEditing(what);
  };

  const saveEdit = async () => {
    const what = editing;
    setEditing(null);
    if (!what || !draft.trim()) return;
    try {
      if (what === 'name') await setName(draft);
      else await setUsername(draft);
    } catch (e) {
      const typed = draft;
      Alert.alert(
        what === 'name' ? "Couldn't change your name" : "Couldn't change your username",
        e instanceof ApiError && e.status === 409 ? 'Someone already has that one.' : e instanceof Error ? e.message : '',
        // Back into the field with what they typed, to try another.
        [
          {
            text: 'OK',
            onPress: () => {
              setDraft(typed);
              setEditing(what);
            },
          },
        ],
      );
    }
  };

  const add = async () => {
    const username = adding.trim();
    if (!username) return;
    setBusy(true);
    try {
      const res = await addFriend(username);
      setAdding('');
      // A sent request shows up as a waiting row; only an instant friendship needs saying.
      if (res.status === 'friends') Alert.alert("You're friends", `They'd already asked, so you and ${res.friend.displayName} can now see each other's week.`);
      await refresh();
    } catch (e) {
      Alert.alert("Couldn't add them", e instanceof Error ? e.message : '');
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await refresh();
    } catch (e) {
      Alert.alert('Something went wrong', e instanceof Error ? e.message : '');
    }
  };

  const friendMenu = (f: Friend) =>
    showMenu(f.displayName, [
      {
        label: 'Remove friend',
        destructive: true,
        onPress: () => confirm(`Remove ${f.displayName}?`, "You'll stop seeing each other's week.", 'Remove', () => void act(() => removeFriend(f.id))),
      },
    ]);

  const moreMenu = () =>
    showMenu('Your profile', [
      { label: 'Share my username', onPress: () => void Share.share({ message: `Add me on FreeFit: @${me.username}` }) },
      {
        label: 'Delete my profile',
        destructive: true,
        onPress: () =>
          confirm(
            'Delete your profile?',
            'Your name, username, friends and shared numbers are removed from FreeFit. Your training on this phone stays.',
            'Delete',
            () =>
              void (async () => {
                try {
                  await deleteProfile();
                  setLists(null);
                  setNotice({ text: 'Profile deleted. Nothing about you is on FreeFit now.', deleted: true });
                } catch (e) {
                  Alert.alert("Couldn't delete it", e instanceof Error ? e.message : '');
                }
              })(),
          ),
      },
    ]);

  return (
    <View style={styles.screen}>
      <ScreenHeader
        modal
        left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />}
        title="Friends"
        right={<IconButton name="ellipsis-horizontal-circle-outline" onPress={moreMenu} accessibilityLabel="profile options" />}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={loading && lists !== null} onRefresh={() => void refresh()} tintColor={colors.textMuted} />}
      >
        <View style={styles.card}>
          <View style={styles.meRow}>
            <Avatar name={me.name} seed={me.id || me.username} size={64} />
            <View style={styles.meText}>
              {editing === 'name' ? (
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  onBlur={() => void saveEdit()}
                  onSubmitEditing={() => void saveEdit()}
                  autoFocus
                  selectTextOnFocus
                  placeholder="Your name"
                  placeholderTextColor={colors.textMuted}
                  clearButtonMode="while-editing"
                  autoCapitalize="words"
                  maxLength={30}
                  returnKeyType="done"
                  style={[styles.meName, styles.input]}
                />
              ) : (
                <Pressable onPress={() => startEdit('name')} accessibilityRole="button" accessibilityLabel="change your name" style={styles.editable}>
                  <Text style={styles.meName} numberOfLines={1}>
                    {me.name}
                  </Text>
                  <Ionicons name="pencil" size={15} color={colors.textMuted} />
                </Pressable>
              )}
              {editing === 'username' ? (
                <TextInput
                  value={draft}
                  onChangeText={(t) => setDraft(t.toLowerCase().replace(/[^a-z0-9_.@]/g, ''))}
                  onBlur={() => void saveEdit()}
                  onSubmitEditing={() => void saveEdit()}
                  autoFocus
                  selectTextOnFocus
                  autoCapitalize="none"
                  autoCorrect={false}
                  clearButtonMode="while-editing"
                  maxLength={20}
                  returnKeyType="done"
                  style={[styles.meUser, styles.input]}
                />
              ) : (
                <Pressable onPress={() => startEdit('username')} accessibilityRole="button" accessibilityLabel="change your username" style={styles.editable}>
                  <Text style={styles.meUser}>@{me.username}</Text>
                  <Ionicons name="pencil" size={13} color={colors.textMuted} />
                </Pressable>
              )}
            </View>
          </View>
          <Tiles stats={mine} />
        </View>

        <View style={styles.addRow}>
          <TextInput
            value={adding}
            onChangeText={(t) => setAdding(t.toLowerCase())}
            placeholder="Add a friend by username"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="send"
            onSubmitEditing={() => void add()}
            style={styles.addInput}
          />
          <Pressable onPress={() => void add()} disabled={busy || !adding.trim()} accessibilityRole="button" style={({ pressed }) => [styles.addButton, (pressed || busy || !adding.trim()) && styles.dim]}>
            {busy ? <ActivityIndicator color={colors.text} /> : <Ionicons name="person-add" size={20} color={colors.text} />}
          </Pressable>
        </View>

        {notice ? (
          <View style={styles.notice}>
            <Ionicons name={notice.deleted ? 'checkmark-circle-outline' : 'cloud-offline-outline'} size={20} color={colors.textMuted} />
            <Text style={styles.noticeText}>{notice.text}</Text>
            <Pressable onPress={() => void refresh()} hitSlop={8}>
              <Text style={styles.link}>{notice.deleted ? 'Start again' : 'Retry'}</Text>
            </Pressable>
          </View>
        ) : null}
        {loading && !lists && !notice ? <ActivityIndicator style={styles.spinner} color={colors.textMuted} /> : null}

        {lists && lists.incoming.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Requests</Text>
            {lists.incoming.map((f) => (
              <View key={f.id} style={styles.requestRow}>
                <Avatar name={f.displayName} seed={f.id} />
                <View style={styles.flex}>
                  <Text style={styles.friendName}>{f.displayName}</Text>
                  <Text style={styles.muted}>@{f.username} wants to be friends</Text>
                </View>
                <Pressable onPress={() => void act(() => removeFriend(f.id))} hitSlop={6} style={styles.declineButton}>
                  <Ionicons name="close" size={20} color={colors.textMuted} />
                </Pressable>
                <Pressable onPress={() => void act(() => acceptFriend(f.id))} hitSlop={6} style={styles.acceptButton}>
                  <Text style={styles.acceptText}>Accept</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {lists ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Friends</Text>
            {lists.friends.length === 0 ? (
              <Text style={styles.empty}>
                No friends yet. Add someone by their username, or share yours ({`@${me.username}`}) from the ⋯ menu. You both see each other's week once
                they accept.
              </Text>
            ) : (
              lists.friends.map((f) => (
                <Pressable key={f.id} onLongPress={() => friendMenu(f)} delayLongPress={350} style={styles.card}>
                  <View style={styles.friendHead}>
                    <Avatar name={f.displayName} seed={f.id} />
                    <View style={styles.flex}>
                      <Text style={styles.friendName}>{f.displayName}</Text>
                      <Text style={styles.muted}>
                        @{f.username}
                        {f.statsAt ? ` · updated ${relativeLabel(toDateKey(new Date(f.statsAt)))}` : ''}
                      </Text>
                    </View>
                    <IconButton name="ellipsis-horizontal" size={20} color={colors.textMuted} onPress={() => friendMenu(f)} accessibilityLabel={`${f.displayName} options`} />
                  </View>
                  <Tiles stats={f.stats ? asOfToday(f.stats, f.statsAt, todayKey()) : null} />
                  {f.stats?.best?.length ? (
                    <Text style={styles.best} numberOfLines={2}>
                      Best: {f.stats.best.map((b) => `${b.name} ${b.kg}\u00a0kg`).join(' · ')}
                    </Text>
                  ) : null}
                </Pressable>
              ))
            )}
            {lists.outgoing.map((f) => (
              <View key={f.id} style={styles.requestRow}>
                <Avatar name={f.displayName} seed={f.id} size={36} />
                <View style={styles.flex}>
                  <Text style={styles.friendName}>{f.displayName}</Text>
                  <Text style={styles.muted}>Request sent · waiting for them</Text>
                </View>
                <Pressable onPress={() => void act(() => removeFriend(f.id))} hitSlop={8}>
                  <Text style={styles.link}>Cancel</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.privacy}>
          No login. Friends see only your name, your username and the numbers on your card above (plus your three best lifts). Delete it all from the ⋯
          menu whenever you like.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  flex: { flex: 1, gap: 2 },
  card: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
  meRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  meText: { flex: 1, gap: 4 },
  editable: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  meName: { color: colors.text, fontSize: 22, fontWeight: '800', flexShrink: 1 },
  meUser: { color: colors.textMuted, fontSize: 15 },
  input: { padding: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.accent },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.text, fontWeight: '800' },
  tiles: { flexDirection: 'row', justifyContent: 'space-between' },
  rideLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tile: { flex: 1, alignItems: 'center', gap: 2 },
  tileValue: { color: colors.text, fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tileUnit: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  tileLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  addRow: { flexDirection: 'row', gap: spacing.sm },
  addInput: { flex: 1, height: 48, borderRadius: radius.md, backgroundColor: colors.card, paddingHorizontal: spacing.md, color: colors.text, fontSize: 16 },
  addButton: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.5 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.card },
  noticeText: { flex: 1, color: colors.textMuted, fontSize: 14, lineHeight: 19 },
  link: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  spinner: { marginTop: spacing.lg },
  section: { gap: spacing.sm },
  sectionTitle: { color: colors.textMuted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  empty: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.card },
  declineButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  acceptButton: { paddingHorizontal: spacing.md, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  acceptText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  friendHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  friendName: { color: colors.text, fontSize: 17, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 13 },
  best: { color: colors.textMuted, fontSize: 13 },
  privacy: { color: colors.textMuted, fontSize: 12, lineHeight: 17, textAlign: 'center', paddingHorizontal: spacing.md },
});
