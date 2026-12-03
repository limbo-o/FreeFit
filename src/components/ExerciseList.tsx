import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLiveQuery } from '../db/live';
import { listExercises, type ExerciseSummary } from '../db/repo/exercises';
import type { Category } from '../domain/categories';
import { relativeLabel } from '../domain/dates';
import { colors, radius, spacing } from '../theme';
import { CategoryChips } from './CategoryChips';
import { ExerciseArt } from './ExerciseArt';
import { CategoryDot } from './CategoryDot';
import { EmptyState } from './EmptyState';
import { musclesFor } from '../domain/muscles';

type Props = {
  onPress: (exercise: ExerciseSummary) => void;
  onInfo?: (exercise: ExerciseSummary) => void;
};

const CARDIO = 'Cardio';

/** Searchable, category-filterable exercise catalogue. Shared by the Exercises tab and the picker. */
export function ExerciseList({ onPress, onInfo }: Props) {
  const navigation = useNavigation();
  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const exercises = useLiveQuery(listExercises);

  // Cardio has its own tab, with GPS runs and every machine; strength keeps to lifting (and holds).
  const { filtered, cardioMatch } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (e: ExerciseSummary) => !q || e.name.toLowerCase().includes(q);
    return {
      filtered: exercises.filter((e) => e.category !== CARDIO && (categories.length === 0 || categories.includes(e.category)) && matches(e)),
      cardioMatch: q.length > 1 && exercises.some((e) => e.category === CARDIO && matches(e)),
    };
  }, [exercises, query, categories]);

  // One category at a time: picking another moves to it, picking the current one clears the filter.
  const toggleCategory = (c: Category) => setCategories((prev) => (prev.includes(c) ? [] : [c]));

  return (
    <View style={styles.wrap}>
      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Exercise name"
          placeholderTextColor={colors.textMuted}
          autoCorrect={false}
          clearButtonMode="while-editing"
          style={styles.searchInput}
        />
      </View>
      <CategoryChips selected={categories} onToggle={toggleCategory} hide={[CARDIO]} onAdd={() => navigation.navigate('CategoryForm', { kind: 'exercise' })} />
      {cardioMatch ? (
        <View style={styles.cardioHint}>
          <Ionicons name="fitness" size={18} color={colors.accent} />
          <Text style={styles.cardioHintText}>Looking for cardio? It has its own tab now, with runs and rides tracked by GPS and every machine.</Text>
        </View>
      ) : null}
      <FlatList
        data={filtered}
        keyExtractor={(e) => String(e.id)}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          query.trim() || categories.length > 0 ? (
            <EmptyState icon="search-outline" title="No matches" hint="Clear the search or the category filter." />
          ) : (
            <EmptyState icon="barbell-outline" title="No exercises" hint="Tap + to add one." />
          )
        }
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable onPress={() => onPress(item)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <CategoryDot category={item.category} size={14} />
            {/* What the movement actually trains, which the name alone often doesn't say.
                Fixed width so a one-figure row and a two-figure row keep the same left edge. */}
            <View style={styles.map}>
              <ExerciseArt name={item.name} worked={musclesFor(item.name, item.category)} size={52} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.sub}>
                {item.measure === 'time' ? 'Timed · ' : ''}
                {item.workoutCount === 0
                  ? 'Never done'
                  : `${item.workoutCount} workout${item.workoutCount === 1 ? '' : 's'} (${relativeLabel(item.lastDate!)})`}
              </Text>
            </View>
            {onInfo ? (
              <Pressable onPress={() => onInfo(item)} hitSlop={10} accessibilityLabel={`edit ${item.name}`}>
                <Ionicons name="information-circle-outline" size={26} color={colors.accent} />
              </Pressable>
            ) : null}
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cardioHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  cardioHintText: { flex: 1, color: colors.textMuted, fontSize: 14, lineHeight: 19 },
  map: { width: 54, alignItems: 'center' },
  wrap: { flex: 1 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 17 },
  list: { paddingBottom: spacing.xl },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  pressed: { backgroundColor: colors.card },
  rowText: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: 17 },
  sub: { color: colors.textMuted, fontSize: 14 },
});
