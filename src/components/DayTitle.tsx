import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { relativeLabel } from '../domain/dates';
import type { CalendarKind } from '../navigation/types';
import { useSelectedDate } from '../state/selectedDate';
import { tipDone } from '../state/tips';
import { colors } from '../theme';
import { TipTarget } from './TipTarget';

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Header title ("Today", "Yesterday", "In 3 days"); tapping opens this tab's calendar. */
export function DayTitle({ kind }: { kind: CalendarKind }) {
  const navigation = useNavigation();
  const date = useSelectedDate();
  return (
    <TipTarget id="calendar">
      <Pressable
        onPress={() => {
          tipDone('calendar');
          navigation.navigate('Calendar', { kind });
        }}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="open calendar"
        style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
      >
        <Text style={styles.title}>{capitalise(relativeLabel(date))}</Text>
        <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
      </Pressable>
    </TipTarget>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pressed: { opacity: 0.6 },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
});
