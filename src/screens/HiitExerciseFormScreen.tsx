import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CategoryChips } from '../components/CategoryChips';
import { DurationStepper } from '../components/DurationStepper';
import { IconButton } from '../components/IconButton';
import { confirm } from '../components/menu';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { createHiitExercise, deleteHiitExercise, getHiitExercise, updateHiitExercise, MAX_ROUNDS, type HiitKind } from '../db/repo/hiit';
import type { HiitCategory } from '../domain/hiitCategories';
import type { RootScreenProps } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

const WORK_PRESETS = [20, 30, 45, 60, 90, 120];
const REST_PRESETS = [15, 30, 60, 90, 120];
const STEADY_PRESETS = [5 * 60, 10 * 60, 15 * 60, 20 * 60, 30 * 60];

/** Add/edit a catalogue HIIT exercise: name, category and the shape a new block starts with. */
export function HiitExerciseFormScreen({ navigation, route }: RootScreenProps<'HiitExerciseForm'>) {
  const { exerciseId } = route.params;
  const existing = exerciseId !== undefined ? getHiitExercise(exerciseId) : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState<HiitCategory | null>(existing?.category ?? null);
  const [kind, setKind] = useState<HiitKind>(existing?.kind ?? 'interval');
  const [work, setWork] = useState(existing?.workSeconds ?? 30);
  const [rest, setRest] = useState(existing?.restSeconds ?? 30);
  const [rounds, setRounds] = useState(existing?.rounds ?? 8);

  const save = () => {
    if (!name.trim()) return Alert.alert('Name required', 'Give the exercise a name.');
    if (!category) return Alert.alert('Category required', 'Pick a category for the exercise.');
    const input = { name, category, kind, workSeconds: work, restSeconds: kind === 'interval' ? rest : 0, rounds: kind === 'interval' ? rounds : 1 };
    if (existing) updateHiitExercise(existing.id, input);
    else createHiitExercise(input);
    navigation.goBack();
  };

  const remove = () =>
    confirm('Delete exercise?', 'Blocks already in routines or logged days keep their copy.', 'Delete', () => {
      deleteHiitExercise(existing!.id);
      navigation.goBack();
    });

  const switchKind = (k: HiitKind) => {
    setKind(k);
    if (k === 'steady' && work < 5 * 60) setWork(20 * 60);
    if (k === 'interval' && work > 5 * 60) setWork(30);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        modal
        left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />}
        title={existing ? 'Edit Exercise' : 'New Exercise'}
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
            placeholder="e.g. Assault Bike"
            placeholderTextColor={colors.textMuted}
            autoFocus={!existing}
            autoCapitalize="words"
            returnKeyType="done"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Category</Text>
        </View>
        <CategoryChips kind="hiit" selected={category ? [category] : []} onToggle={setCategory} onAdd={() => navigation.navigate('CategoryForm', { kind: 'hiit' })} />

        <View style={styles.field}>
          <Text style={styles.label}>Usual shape</Text>
          <Text style={styles.hint}>What a new block of this exercise starts as. You can still change it per block.</Text>
          <View style={styles.segments}>
            {(['interval', 'steady'] as HiitKind[]).map((k) => (
              <Pressable key={k} onPress={() => switchKind(k)} style={({ pressed }) => [styles.segment, kind === k && styles.segmentActive, pressed && styles.pressed]}>
                <Text style={[styles.segmentText, kind === k && styles.segmentTextActive]}>{k === 'interval' ? 'Intervals' : 'Steady'}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{kind === 'interval' ? 'Work' : 'Duration'}</Text>
          <DurationStepper seconds={work} onChange={setWork} step={kind === 'interval' ? 5 : 60} min={5} presets={kind === 'interval' ? WORK_PRESETS : STEADY_PRESETS} />
        </View>

        {kind === 'interval' ? (
          <>
            <View style={styles.field}>
              <Text style={styles.label}>Rest</Text>
              <DurationStepper seconds={rest} onChange={setRest} step={5} min={0} presets={REST_PRESETS} />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Rounds</Text>
              <View style={styles.rounds}>
                <Pressable onPress={() => setRounds(Math.max(1, rounds - 1))} hitSlop={6} style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}>
                  <Text style={styles.roundBtnText}>−</Text>
                </Pressable>
                <Text style={styles.roundValue}>{rounds}</Text>
                <Pressable onPress={() => setRounds(Math.min(MAX_ROUNDS, rounds + 1))} hitSlop={6} style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}>
                  <Text style={styles.roundBtnText}>+</Text>
                </Pressable>
              </View>
            </View>
          </>
        ) : null}

        {existing ? <PrimaryButton label="Delete exercise" icon="trash-outline" variant="danger" onPress={remove} /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingVertical: spacing.md, gap: spacing.lg, paddingBottom: spacing.xl * 2 },
  save: { color: colors.accent, fontSize: 17, fontWeight: '600' },
  field: { paddingHorizontal: spacing.md, gap: spacing.md },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase' },
  hint: { color: colors.textMuted, fontSize: 13, marginTop: -spacing.sm },
  input: { color: colors.text, fontSize: 20, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  segments: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.sm, padding: 2 },
  segment: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: radius.sm - 2 },
  segmentActive: { backgroundColor: colors.border },
  pressed: { opacity: 0.6 },
  segmentText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  segmentTextActive: { color: colors.text },
  rounds: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  roundBtn: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  roundBtnText: { color: colors.text, fontSize: 26, lineHeight: 30, fontWeight: '600' },
  roundValue: { minWidth: 60, textAlign: 'center', color: colors.text, fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
