import { StyleSheet, Text, View } from 'react-native';
import { addDays, formatDayTitle } from '../domain/dates';
import { setSelectedDate, useSelectedDate } from '../state/selectedDate';
import { tipDone } from '../state/tips';
import { colors, spacing } from '../theme';
import { IconButton } from './IconButton';
import { TipTarget } from './TipTarget';

/** ‹ Friday, 11 September 2026 › row shared by the Workout and Stretches tabs. */
export function DateNav() {
  const date = useSelectedDate();
  const go = (days: number) => {
    tipDone('days');
    setSelectedDate(addDays(date, days));
  };
  return (
    <View style={styles.row}>
      <IconButton name="chevron-back" color={colors.accent} size={28} onPress={() => go(-1)} accessibilityLabel="previous day" />
      <Text style={styles.title}>{formatDayTitle(date)}</Text>
      <TipTarget id="days">
        <IconButton name="chevron-forward" color={colors.accent} size={28} onPress={() => go(1)} accessibilityLabel="next day" />
      </TipTarget>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  title: { flex: 1, textAlign: 'center', color: colors.text, fontSize: 18, fontWeight: '700' },
});
