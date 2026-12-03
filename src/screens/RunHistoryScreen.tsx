import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '../components/EmptyState';
import { IconButton } from '../components/IconButton';
import { LineChart } from '../components/LineChart';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLiveQuery } from '../db/live';
import { lastSport, listRuns, type Run } from '../db/repo/runs';
import { addDays, formatShortDate, fromDateKey, todayKey } from '../domain/dates';
import { formatClock, formatKm, rateOf, SPORTS, type Sport } from '../domain/run';
import type { RootScreenProps } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

/** Monday of the week a day falls in. */
function weekStart(date: string): string {
  const d = fromDateKey(date);
  return addDays(date, -((d.getDay() + 6) % 7));
}

function total(runs: Run[]) {
  const metres = runs.reduce((s, r) => s + r.distanceM, 0);
  const seconds = runs.reduce((s, r) => s + r.activeS, 0);
  return { km: formatKm(metres), count: runs.length, time: formatClock(seconds * 1000) };
}

/** Every run, or every ride: this week and this month at a glance, distance over time, and the list. */
export function RunHistoryScreen({ navigation, route }: RootScreenProps<'RunHistory'>) {
  const [sport, setSport] = useState<Sport>(() => route.params?.sport ?? lastSport());
  const s = SPORTS[sport];
  const runs = useLiveQuery(() => listRuns(sport), [sport]);
  const today = todayKey();
  const week = total(runs.filter((r) => r.date >= weekStart(today)));
  const month = total(runs.filter((r) => r.date.slice(0, 7) === today.slice(0, 7)));
  const all = total(runs);
  const rate = (r: Run) => {
    const x = rateOf(sport, r.distanceM, r.activeS * 1000);
    return `${x.value} ${x.unit}`;
  };
  const chart = [...runs].reverse().map((r) => ({
    x: Date.parse(r.date),
    y: r.distanceM / 1000,
    label: `${formatShortDate(r.date)} · ${rate(r)}`,
  }));

  return (
    <View style={styles.screen}>
      <ScreenHeader modal left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />} title={`Your ${s.plural}`} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.segments} accessibilityRole="tablist">
          {(Object.keys(SPORTS) as Sport[]).map((k) => (
            <Pressable
              key={k}
              onPress={() => setSport(k)}
              accessibilityRole="tab"
              accessibilityState={{ selected: k === sport }}
              style={[styles.segment, k === sport && styles.segmentOn]}
            >
              <Ionicons name={SPORTS[k].icon} size={18} color={k === sport ? colors.text : colors.textMuted} />
              <Text style={[styles.segmentText, k === sport && styles.segmentTextOn]}>{SPORTS[k].label}s</Text>
            </Pressable>
          ))}
        </View>
        {runs.length === 0 ? (
          <EmptyState icon={sport === 'ride' ? 'bicycle-outline' : 'walk-outline'} title={`No ${s.plural} yet`} hint="Start one from the Cardio tab and it will show up here." />
        ) : (
          <>
            <View style={styles.totals}>
              {[
                { label: 'This week', t: week },
                { label: 'This month', t: month },
                { label: 'All time', t: all },
              ].map(({ label, t }) => (
                <View key={label} style={styles.total}>
                  <Text style={styles.totalKm}>
                    {t.km}
                    <Text style={styles.totalUnit}> km</Text>
                  </Text>
                  <Text style={styles.totalSub}>
                    {t.count} {t.count === 1 ? s.noun : s.plural}
                  </Text>
                  <Text style={styles.totalLabel}>{label}</Text>
                </View>
              ))}
            </View>
            <LineChart days points={chart} format={(y) => `${y.toFixed(2)} km`} axisFormat={(y) => y.toFixed(1)} />
            <View style={styles.list}>
              {runs.map((r) => (
                <Pressable
                  key={r.id}
                  onPress={() => navigation.navigate('RunSummary', { runId: r.id })}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                >
                  <Ionicons name={s.icon} size={22} color={colors.accent} />
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{formatKm(r.distanceM)} km</Text>
                    <Text style={styles.rowSub}>
                      {formatShortDate(r.date)} · {formatClock(r.activeS * 1000)} · {rate(r)}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.border} />
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  segments: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.sm, padding: 3 },
  segment: { flex: 1, flexDirection: 'row', gap: 6, paddingVertical: 9, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm - 2 },
  segmentOn: { backgroundColor: colors.cardHeader },
  segmentText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  segmentTextOn: { color: colors.text },
  totals: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: spacing.md },
  total: { flex: 1, alignItems: 'center', gap: 2 },
  totalKm: { color: colors.text, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  totalUnit: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  totalSub: { color: colors.textMuted, fontSize: 13 },
  totalLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  list: { backgroundColor: colors.card, borderRadius: radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  rowSub: { color: colors.textMuted, fontSize: 13 },
  pressed: { backgroundColor: colors.cardHeader },
});
