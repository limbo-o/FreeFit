import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { CategoryChips } from '../components/CategoryChips';
import { IconButton } from '../components/IconButton';
import { confirm } from '../components/menu';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { createStretch, deleteStretch, getStretch, updateStretch } from '../db/repo/stretches';
import { DEFAULT_STRETCH_AREA, type StretchArea } from '../domain/stretchAreas';
import type { RootScreenProps } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

/** Add/edit a catalogue stretch: its name, body part and whether it has a left and right side. */
export function StretchFormScreen({ navigation, route }: RootScreenProps<'StretchForm'>) {
  const { stretchId } = route.params;
  const existing = stretchId !== undefined ? getStretch(stretchId) : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [twoSided, setTwoSided] = useState(existing?.twoSided ?? false);
  const [area, setArea] = useState<StretchArea>(existing?.area ?? DEFAULT_STRETCH_AREA);
  const [reps, setReps] = useState(String(existing?.defaultReps ?? 0));

  const save = () => {
    if (!name.trim()) return Alert.alert('Name required', 'Give the stretch a name.');
    const count = Math.max(0, Math.round(Number(reps.replace(',', '.')) || 0));
    if (existing) updateStretch(existing.id, name, twoSided, area, count);
    else createStretch(name, twoSided, area, count);
    navigation.goBack();
  };

  const remove = () =>
    confirm('Delete stretch?', 'It will be removed from every routine and logged day.', 'Delete', () => {
      deleteStretch(existing!.id);
      navigation.goBack();
    });

  return (
    <View style={styles.screen}>
      <ScreenHeader
        modal
        left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />}
        title={existing ? 'Edit Stretch' : 'New Stretch'}
        right={
          <Pressable onPress={save} hitSlop={10} accessibilityRole="button">
            <Text style={styles.save}>Save</Text>
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.field}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Crescent Lunge"
            placeholderTextColor={colors.textMuted}
            autoFocus={!existing}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={save}
            style={styles.input}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Body part</Text>
        </View>
        <CategoryChips kind="stretch" selected={[area]} onToggle={setArea} onAdd={() => navigation.navigate('CategoryForm', { kind: 'stretch' })} />
        <View style={styles.field}>
          <Text style={styles.label}>Reps</Text>
          <Text style={styles.switchHint}>Leave at 0 for a timed hold. Above 0 the stretch is counted instead: it shows "N reps · tap when done".</Text>
          <TextInput
            value={reps}
            onChangeText={setReps}
            keyboardType="number-pad"
            selectTextOnFocus
            returnKeyType="done"
            accessibilityLabel="reps per side"
            style={styles.input}
          />
        </View>
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.switchLabel}>Left & right sides</Text>
            <Text style={styles.switchHint}>The hold time is split in half: run the left side, then tap again for the right.</Text>
          </View>
          <Switch value={twoSided} onValueChange={setTwoSided} trackColor={{ true: colors.accent }} />
        </View>
        {existing ? <PrimaryButton label="Delete stretch" icon="trash-outline" variant="danger" onPress={remove} /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingVertical: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl * 2 },
  save: { color: colors.accent, fontSize: 17, fontWeight: '600' },
  field: { paddingHorizontal: spacing.md, gap: spacing.sm },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase' },
  input: { color: colors.text, fontSize: 20, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  switchText: { flex: 1, gap: 4 },
  switchLabel: { color: colors.text, fontSize: 17 },
  switchHint: { color: colors.textMuted, fontSize: 13 },
});
