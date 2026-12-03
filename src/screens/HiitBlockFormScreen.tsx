import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { DurationStepper } from '../components/DurationStepper';
import { IconButton } from '../components/IconButton';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  addHiitItem,
  addHiitTemplateItem,
  getHiitItem,
  getHiitTemplateItem,
  removeHiitItem,
  removeHiitTemplateItem,
  updateHiitItem,
  updateHiitTemplateItem,
  type HiitKind,
  MAX_ROUNDS,
} from '../db/repo/hiit';
import { offerHiitTemplateFromDay } from '../domain/createTemplate';
import { formatDuration } from '../domain/dates';
import { blockSeconds } from '../db/repo/hiit';
import type { RootScreenProps } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

const WORK_PRESETS = [20, 30, 45, 60, 90, 120];
const REST_PRESETS = [15, 30, 60, 90, 120];
const STEADY_PRESETS = [5 * 60, 10 * 60, 15 * 60, 20 * 60, 30 * 60];

/**
 * Add/edit one HIIT block: name, interval vs steady, work/rest lengths and rounds. New blocks
 * arrive from the exercise picker with `preset` (the exercise's usual shape) filled in.
 */
export function HiitBlockFormScreen({ navigation, route }: RootScreenProps<'HiitBlockForm'>) {
  const { target, itemId, preset } = route.params;
  const existing = itemId === undefined ? null : target.kind === 'template' ? getHiitTemplateItem(itemId) : getHiitItem(itemId);
  const start = existing ?? preset ?? null;
  const [name, setName] = useState(start?.name ?? '');
  const [kind, setKind] = useState<HiitKind>(start?.kind ?? 'interval');
  const [work, setWork] = useState(start?.workSeconds ?? 30);
  const [rest, setRest] = useState(start?.restSeconds ?? 90);
  const [rounds, setRounds] = useState(start?.rounds ?? 8);

  const input = { name, kind, workSeconds: work, restSeconds: rest, rounds };
  const total = blockSeconds({ kind, workSeconds: work, restSeconds: rest, rounds });

  const save = () => {
    if (!name.trim()) return Alert.alert('Name required', 'What is this block? e.g. Bike sprints.');
    if (existing) {
      if (target.kind === 'template') updateHiitTemplateItem(existing.id, input);
      else updateHiitItem(existing.id, input);
    } else if (target.kind === 'template') {
      addHiitTemplateItem(target.templateId, input);
    } else {
      addHiitItem(target.date, input);
      // A day from a routine was kept in step by the add itself; one that isn't can become a routine.
      offerHiitTemplateFromDay(target.date);
    }
    navigation.goBack();
  };

  const remove = () => {
    if (!existing) return;
    if (target.kind === 'template') removeHiitTemplateItem(existing.id);
    else removeHiitItem(existing.id);
    navigation.goBack();
  };

  const switchKind = (k: HiitKind) => {
    setKind(k);
    // Sensible starting lengths for each shape.
    if (k === 'steady' && work < 5 * 60) setWork(20 * 60);
    if (k === 'interval' && work > 5 * 60) setWork(30);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        modal
        left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />}
        title={existing ? 'Edit Block' : 'New Block'}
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
            placeholder="e.g. Bike sprints"
            placeholderTextColor={colors.textMuted}
            autoFocus={!start}
            autoCapitalize="sentences"
            returnKeyType="done"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Type</Text>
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

        <Text style={styles.total}>Total {formatDuration(total)}</Text>

        {existing ? <PrimaryButton label="Remove block" icon="trash-outline" variant="danger" onPress={remove} /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingVertical: spacing.md, gap: spacing.xl, paddingBottom: spacing.xl * 2 },
  save: { color: colors.accent, fontSize: 17, fontWeight: '600' },
  field: { paddingHorizontal: spacing.md, gap: spacing.md },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase' },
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
  total: { color: colors.textMuted, fontSize: 15, textAlign: 'center' },
});
