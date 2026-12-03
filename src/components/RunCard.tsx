import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLiveQuery } from '../db/live';
import { listRuns, runsOn } from '../db/repo/runs';
import { addDays, fromDateKey, todayKey } from '../domain/dates';
import { formatClock, formatKm, rateOf, SPORTS, type Sport } from '../domain/run';
import { activeMsAt, useRun } from '../run/tracker';
import { setSelectedDate } from '../state/selectedDate';
import { tipDone } from '../state/tips';
import { colors, radius, spacing } from '../theme';
import { HeroCard } from './HeroCard';
import { RunArt } from './RunArt';
import { TipTarget } from './TipTarget';

const SPORT_LIST = Object.keys(SPORTS) as Sport[];

/**
 * The top of the Cardio tab. The day's routine is the page, so starting a run or a ride is two
 * small buttons above it rather than a card competing with it; the big map card only appears
 * while something is being recorded, when it is the thing that matters. The buttons are there
 * on every day, so they never seem to vanish: a recording is always of now, so starting one
 * from another day brings the view back to today, where it will be saved.
 */
export function RunQuickStart({ date }: { date: string }) {
  const navigation = useNavigation();
  const run = useRun();
  const [now, setNow] = useState(Date.now());
  const week = useLiveQuery(() => {
    const monday = addDays(todayKey(), -((fromDateKey(todayKey()).getDay() + 6) % 7));
    const all = listRuns();
    const km = (sport: Sport) => all.filter((r) => r.sport === sport && r.date >= monday).reduce((s, r) => s + r.distanceM, 0);
    return { run: km('run'), ride: km('ride'), any: all.length > 0 };
  });

  // The live card's clock.
  useEffect(() => {
    if (run.status === 'idle') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [run.status]);

  const open = (sport: Sport) => {
    tipDone('runStart');
    if (date !== todayKey()) setSelectedDate(todayKey());
    navigation.navigate('Run', { sport });
  };

  if (run.status !== 'idle') {
    const rate = rateOf(run.sport, run.distanceM, activeMsAt(run, now));
    return (
      <HeroCard
        art={<RunArt sport={run.sport} />}
        tag={{ label: run.status === 'paused' ? 'PAUSED' : 'RECORDING', live: run.status === 'running' }}
        title={`${formatKm(run.distanceM)} km`}
        subtitle={`${SPORTS[run.sport].label} · ${formatClock(activeMsAt(run, now))} · ${rate.value} ${rate.unit}`}
        action={{ label: `Open ${SPORTS[run.sport].noun}`, icon: 'map', onPress: () => open(run.sport) }}
      />
    );
  }
  const summary = [week.run > 0 ? `${formatKm(week.run)} km run` : null, week.ride > 0 ? `${formatKm(week.ride)} km ridden` : null].filter(Boolean).join(' · ');

  return (
    <TipTarget id="runStart" style={styles.wrap}>
      <View style={styles.tiles}>
        {SPORT_LIST.map((sport) => (
          <Pressable
            key={sport}
            onPress={() => open(sport)}
            accessibilityRole="button"
            accessibilityLabel={`start a ${SPORTS[sport].noun}`}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
          >
            <View style={styles.tileIcon}>
              <Ionicons name={SPORTS[sport].icon} size={22} color={colors.accent} />
            </View>
            <View style={styles.tileText}>
              <Text style={styles.tileTitle}>{SPORTS[sport].label}</Text>
              <Text style={styles.tileSub}>GPS</Text>
            </View>
            <Ionicons name="play" size={16} color={colors.accent} />
          </Pressable>
        ))}
      </View>
      {week.any ? (
        <Pressable onPress={() => navigation.navigate('RunHistory')} hitSlop={6} accessibilityRole="button" style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <Text style={styles.linkText} numberOfLines={1}>
            {summary ? `This week: ${summary}` : 'Your runs and rides'}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={colors.accent} />
        </Pressable>
      ) : null}
    </TipTarget>
  );
}

/** The runs and rides recorded on a day, listed with the rest of what was done. */
export function RunsOnDay({ date }: { date: string }) {
  const navigation = useNavigation();
  const day = useLiveQuery(() => runsOn(date), [date]);
  if (day.length === 0) return null;
  return (
    <View style={styles.list}>
      {day.map((r) => {
        const rate = rateOf(r.sport, r.distanceM, r.activeS * 1000);
        return (
          <Pressable
            key={r.id}
            onPress={() => navigation.navigate('RunSummary', { runId: r.id })}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <View style={styles.rowIcon}>
              <Ionicons name={SPORTS[r.sport].icon} size={22} color={colors.accent} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>
                {SPORTS[r.sport].label} · {formatKm(r.distanceM)} km
              </Text>
              <Text style={styles.rowSub}>
                {formatClock(r.activeS * 1000)} · {rate.value} {rate.unit}
                {r.ascentM > 0 ? ` · ${Math.round(r.ascentM)} m climb` : ''}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.border} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: spacing.md, gap: spacing.sm },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  tileIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.cardHeader, alignItems: 'center', justifyContent: 'center' },
  tileText: { flex: 1 },
  tileTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  tileSub: { color: colors.textMuted, fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', paddingHorizontal: spacing.xs },
  linkText: { color: colors.accent, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  list: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.cardHeader, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  rowSub: { color: colors.textMuted, fontSize: 14 },
  pressed: { opacity: 0.75 },
});
