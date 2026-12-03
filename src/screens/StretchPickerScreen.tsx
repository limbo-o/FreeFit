import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CategoryChips } from '../components/CategoryChips';
import { BodyMap } from '../components/BodyMap';
import { CategoryDot } from '../components/CategoryDot';
import { stretchMusclesFor } from '../domain/muscles';
import { EmptyState } from '../components/EmptyState';
import { IconButton } from '../components/IconButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLiveQuery } from '../db/live';
import { addStretchItem, addStretchTemplateItem, listStretches } from '../db/repo/stretches';
import { offerStretchTemplateFromDay } from '../domain/createTemplate';
import { formatDuration } from '../domain/dates';
import { colorFor } from '../db/repo/categories';
import type { StretchArea } from '../domain/stretchAreas';
import type { RootScreenProps } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

/** Modal catalogue of stretches, filterable by body part; tapping one adds it to the routine or day it was opened from. */
export function StretchPickerScreen({ navigation, route }: RootScreenProps<'StretchPicker'>) {
  const { target } = route.params;
  const [query, setQuery] = useState('');
  const [areas, setAreas] = useState<StretchArea[]>([]);
  const stretches = useLiveQuery(listStretches);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stretches.filter((s) => (areas.length === 0 || areas.includes(s.area)) && (!q || s.name.toLowerCase().includes(q)));
  }, [stretches, query, areas]);
  // One body part at a time: picking another moves to it, picking the current one clears the filter.
  const toggleArea = (a: StretchArea) => setAreas((prev) => (prev.includes(a) ? [] : [a]));

  const pick = (stretchId: number) => {
    if (target.kind === 'template') {
      addStretchTemplateItem(target.templateId, stretchId);
    } else {
      addStretchItem(target.date, stretchId);
      // A day that came from a routine was kept in step by the add itself; one that didn't can become a routine.
      offerStretchTemplateFromDay(target.date);
    }
    navigation.goBack();
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        modal
        left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />}
        title="Choose Stretch"
        right={<IconButton name="add" size={28} onPress={() => navigation.navigate('StretchForm', {})} accessibilityLabel="new stretch" />}
      />
      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Stretch name"
          placeholderTextColor={colors.textMuted}
          autoCorrect={false}
          clearButtonMode="while-editing"
          style={styles.searchInput}
        />
      </View>
      <CategoryChips kind="stretch" selected={areas} onToggle={toggleArea} onAdd={() => navigation.navigate('CategoryForm', { kind: 'stretch' })} />
      <FlatList
        data={filtered}
        keyExtractor={(s) => String(s.id)}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          query.trim() || areas.length > 0 ? (
            <EmptyState icon="search-outline" title="No matches" hint="Clear the search or the body-part filter." />
          ) : (
            <EmptyState icon="body-outline" title="No stretches" hint="Tap + to add one." />
          )
        }
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable onPress={() => pick(item.id)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <CategoryDot color={colorFor('stretch', item.area)} size={14} />
            {/* What the stretch lengthens, so the body part is a picture and not just a word. */}
            <View style={styles.map}>
              <BodyMap worked={stretchMusclesFor(item.name, item.area)} size={56} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.name}>{item.name}</Text>
              <View style={styles.subRow}>
                {item.twoSided ? (
                  <View style={styles.tag}>
                    <Text style={styles.tagText}>L / R</Text>
                  </View>
                ) : null}
                <Text style={styles.sub}>
                  {item.area} · {formatDuration(item.defaultSeconds)}
                  {item.twoSided ? ' per side' : ''}
                  {item.useCount > 0 ? ` · done ${item.useCount}×` : ''}
                </Text>
              </View>
            </View>
            <Pressable onPress={() => navigation.navigate('StretchForm', { stretchId: item.id })} hitSlop={10} accessibilityLabel={`edit ${item.name}`}>
              <Ionicons name="information-circle-outline" size={26} color={colors.accent} />
            </Pressable>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  map: { width: 34, alignItems: 'center' },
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
  rowText: { flex: 1, gap: 3 },
  name: { color: colors.text, fontSize: 17 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.sm, backgroundColor: colors.card },
  tagText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  sub: { color: colors.textMuted, fontSize: 14 },
});
