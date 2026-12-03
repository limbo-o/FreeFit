import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useLiveQuery } from '../db/live';
import { listSchedules, type ScheduleKind } from '../db/repo/schedules';
import { tipDone } from '../state/tips';
import { colors, radius, spacing } from '../theme';
import { TipTarget } from './TipTarget';

/**
 * Which block of plans this list is showing, and the way into the rest of them. It sits on top
 * of the list rather than in the header so it reads as a label for what is below it.
 */
export function ScheduleBanner({ kind }: { kind: ScheduleKind }) {
  const navigation = useNavigation();
  const { active, count } = useLiveQuery(() => {
    const all = listSchedules(kind);
    return { active: all.find((s) => s.active) ?? null, count: all.length };
  }, [kind]);

  // Nothing has been made for this tab yet, so there is no block to name.
  if (!active) return null;

  return (
    <TipTarget id="schedule" style={styles.wrap}>
      <Pressable
        onPress={() => {
          tipDone('schedule');
          navigation.navigate('Schedules', { kind });
        }}
        accessibilityRole="button"
        accessibilityLabel="change schedule"
        style={({ pressed }) => [styles.banner, pressed && styles.pressed]}
      >
        <Ionicons name="albums-outline" size={16} color={colors.accent} />
        <Text style={styles.text} numberOfLines={1}>
          Schedule: <Text style={styles.name}>{active.name}</Text>
          {count > 1 ? ` · ${count - 1} other${count === 2 ? '' : 's'}` : ''}
        </Text>
        <Ionicons name="swap-horizontal" size={18} color={colors.accent} />
      </Pressable>
    </TipTarget>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
  },
  // The lists it sits on have no side padding of their own; this lines it up with their cards.
  // It sits on the wrapper so the first-run tip's ring hugs the banner itself.
  wrap: { marginHorizontal: spacing.md, marginTop: spacing.sm, marginBottom: spacing.sm },
  text: { flex: 1, color: colors.textMuted, fontSize: 14 },
  name: { color: colors.text, fontWeight: '700' },
  pressed: { backgroundColor: colors.cardHeader },
});
