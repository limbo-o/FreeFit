import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLiveQuery } from '../db/live';
import { listCategories, type CategoryKind } from '../db/repo/categories';
import { colors, radius, spacing } from '../theme';
import { CategoryDot } from './CategoryDot';

type Props = {
  /** Which catalogue's categories to show (strength exercises by default). */
  kind?: CategoryKind;
  selected: string[];
  onToggle: (category: string) => void;
  /** When given, a trailing "+" chip lets the user add a category. */
  onAdd?: () => void;
  /** Categories not offered here (strength leaves Cardio to the Cardio tab). */
  hide?: string[];
};

/** Wrapping row of category filter chips; selected ones are highlighted. */
export function CategoryChips({ kind = 'exercise', selected, onToggle, onAdd, hide = [] }: Props) {
  const categories = useLiveQuery(() => listCategories(kind), [kind]).filter((c) => !hide.includes(c.name));
  return (
    <View style={styles.row}>
      {categories.map((c) => {
        const active = selected.includes(c.name);
        return (
          <Pressable
            key={c.id}
            onPress={() => onToggle(c.name)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
          >
            <CategoryDot color={c.color} />
            <Text style={[styles.label, active && styles.labelActive]}>{c.name}</Text>
          </Pressable>
        );
      })}
      {onAdd ? (
        <Pressable onPress={onAdd} accessibilityRole="button" accessibilityLabel="add category" style={({ pressed }) => [styles.chip, styles.addChip, pressed && styles.pressed]}>
          <Ionicons name="add" size={16} color={colors.accent} />
          <Text style={[styles.label, styles.addLabel]}>Category</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  chipActive: { backgroundColor: colors.cardHeader, borderColor: colors.accent },
  addChip: { borderStyle: 'dashed', borderColor: colors.border, gap: 2, paddingLeft: 6 },
  pressed: { opacity: 0.6 },
  label: { color: colors.text, fontSize: 15 },
  labelActive: { color: colors.accent },
  addLabel: { color: colors.accent },
});
