import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CategoryChips } from '../components/CategoryChips';
import { CategoryDot } from '../components/CategoryDot';
import { EmptyState } from '../components/EmptyState';
import { IconButton } from '../components/IconButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLiveQuery } from '../db/live';
import { listHiitExercises, type HiitExercise } from '../db/repo/hiit';
import { describeBlock } from '../domain/hiit';
import { colorFor } from '../db/repo/categories';
import type { HiitCategory } from '../domain/hiitCategories';
import type { RootScreenProps } from '../navigation/types';
import { colors, spacing } from '../theme';

/**
 * Modal catalogue of HIIT exercises, filterable by category. Picking one opens the block form
 * pre-filled with the exercise's usual shape (work/rest/rounds) for the routine or day it came from.
 */
export function HiitExercisePickerScreen({ navigation, route }: RootScreenProps<'HiitExercisePicker'>) {
  const { target } = route.params;
  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState<HiitCategory[]>([]);
  const exercises = useLiveQuery(listHiitExercises);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((e) => (categories.length === 0 || categories.includes(e.category)) && (!q || e.name.toLowerCase().includes(q)));
  }, [exercises, query, categories]);
  // One category at a time: picking another moves to it, picking the current one clears the filter.
  const toggle = (c: HiitCategory) => setCategories((prev) => (prev.includes(c) ? [] : [c]));

  const pick = (e: HiitExercise) =>
    navigation.replace('HiitBlockForm', {
      target,
      preset: { name: e.name, kind: e.kind, workSeconds: e.workSeconds, restSeconds: e.restSeconds, rounds: e.rounds },
    });

  return (
    <View style={styles.screen}>
      <ScreenHeader
        modal
        left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />}
        title="Choose Exercise"
        right={<IconButton name="add" size={28} onPress={() => navigation.navigate('HiitExerciseForm', {})} accessibilityLabel="new cardio exercise" />}
      />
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
      <CategoryChips kind="hiit" selected={categories} onToggle={toggle} onAdd={() => navigation.navigate('CategoryForm', { kind: 'hiit' })} />
      <FlatList
        data={filtered}
        keyExtractor={(e) => String(e.id)}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          query.trim() || categories.length > 0 ? (
            <EmptyState icon="search-outline" title="No matches" hint="Clear the search or the category filter." />
          ) : (
            <EmptyState icon="fitness-outline" title="No exercises" hint="Tap + to add one." />
          )
        }
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable onPress={() => pick(item)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <CategoryDot color={colorFor('hiit', item.category)} size={14} />
            <View style={styles.rowText}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.sub}>
                {describeBlock(item)}
                {item.useCount > 0 ? ` · done ${item.useCount}×` : ''}
              </Text>
            </View>
            <Pressable onPress={() => navigation.navigate('HiitExerciseForm', { exerciseId: item.id })} hitSlop={10} accessibilityLabel={`edit ${item.name}`}>
              <Ionicons name="information-circle-outline" size={26} color={colors.accent} />
            </Pressable>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 17 },
  list: { paddingBottom: spacing.xl },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  pressed: { backgroundColor: colors.card },
  rowText: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: 17 },
  sub: { color: colors.textMuted, fontSize: 14 },
});
