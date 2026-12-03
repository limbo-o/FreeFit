import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VARIETY_CHOICES } from '../domain/planner';
import { colors, radius, spacing } from '../theme';

/**
 * One exercise's variety setting, under its progression rule: how many workouts it stays before
 * swapping for a close variation (same muscles, another angle, kit you have), or never.
 */
export function VarietyPicker({ every, onChange }: { every: number; onChange: (every: number) => void }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Swap for a variation</Text>
      <Text style={styles.hint}>
        {every > 0
          ? `Every ${every} workouts this changes to a close variation: the same muscles from another angle, on kit you have. Your weights carry over.`
          : 'Off: this exercise stays as it is.'}
      </Text>
      <View style={styles.chips}>
        {VARIETY_CHOICES.map((n) => {
          const on = n === every;
          return (
            <Pressable
              key={n}
              onPress={() => onChange(n)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{n === 0 ? 'Off' : `Every ${n}`}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: spacing.md, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase' },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  // The same chips as the progression rule's "Step" just above it.
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.sm, backgroundColor: colors.bg, borderWidth: 1, borderColor: 'transparent' },
  chipOn: { borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 14 },
  chipTextOn: { color: colors.accent },
  pressed: { opacity: 0.6 },
});
