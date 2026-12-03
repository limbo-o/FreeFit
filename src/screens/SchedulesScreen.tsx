import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { EmptyState } from '../components/EmptyState';
import { IconButton } from '../components/IconButton';
import { confirm, showMenu } from '../components/menu';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLiveQuery } from '../db/live';
import { createHiitTemplate } from '../db/repo/hiit';
import {
  activateSchedule,
  createSchedule,
  deleteSchedule,
  listSchedules,
  renameSchedule,
  type Schedule,
  type ScheduleKind,
} from '../db/repo/schedules';
import { createStretchTemplate } from '../db/repo/stretches';
import { createTemplate } from '../db/repo/templates';
import type { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

/**
 * The blocks of plans for one tab. Only the active one is listed, cycled or suggested on the
 * day, so this is where you swap a whole training block without losing the one you were on.
 */

const COPY: Record<ScheduleKind, { title: string; plural: string; noun: string }> = {
  workout: { title: 'Workout Schedules', plural: 'templates', noun: 'template' },
  stretch: { title: 'Stretch Schedules', plural: 'routines', noun: 'routine' },
  hiit: { title: 'Cardio Schedules', plural: 'routines', noun: 'routine' },
};

export function SchedulesScreen() {
  const navigation = useNavigation();
  const { kind } = useRoute<RouteProp<RootStackParamList, 'Schedules'>>().params;
  const copy = COPY[kind];
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  // `selectTextOnFocus` does nothing for a field that focuses itself (autoFocus) on iOS, so the
  // old name is selected by hand until the first keystroke replaces it.
  const [selectAll, setSelectAll] = useState(false);

  const schedules = useLiveQuery(() => listSchedules(kind), [kind]);

  const startRename = (s: Schedule) => {
    setDraft(s.name);
    setSelectAll(true);
    setEditing(s.id);
  };

  const commitRename = (id: number) => {
    const name = draft.trim();
    if (name) renameSchedule(id, name);
    setEditing(null);
  };

  /** A blank block starts with one empty plan, so it is never a dead end. */
  const createBlank = () => {
    const id = createSchedule(kind, `Schedule ${schedules.length + 1}`, true);
    if (kind === 'workout') navigation.navigate('TemplateEditor', { templateId: createTemplate('New template', id), isNew: true });
    else if (kind === 'stretch') navigation.navigate('StretchTemplateEditor', { templateId: createStretchTemplate('New routine', id), isNew: true });
    else navigation.navigate('HiitTemplateEditor', { templateId: createHiitTemplate('New routine', id), isNew: true });
  };

  const menu = (s: Schedule) =>
    showMenu(s.name, [
      ...(s.active ? [] : [{ label: 'Use this schedule', onPress: () => activateSchedule(s.id) }]),
      { label: 'Rename', onPress: () => startRename(s) },
      ...(schedules.length > 1
        ? [
            {
              label: 'Delete',
              destructive: true,
              onPress: () =>
                confirm(
                  `Delete "${s.name}"?`,
                  `Its ${s.planCount} ${s.planCount === 1 ? copy.noun : copy.plural} go with it. Days you have already logged are kept.`,
                  'Delete',
                  () => deleteSchedule(s.id),
                ),
            },
          ]
        : []),
    ]);

  const row = (s: Schedule) => (
    <Pressable
      key={s.id}
      onPress={() => (s.active ? undefined : activateSchedule(s.id))}
      accessibilityRole="radio"
      accessibilityState={{ selected: s.active }}
      style={({ pressed }) => [styles.row, s.active && styles.rowOn, pressed && styles.pressed]}
    >
      <Ionicons
        name={s.active ? 'radio-button-on' : 'radio-button-off'}
        size={24}
        color={s.active ? colors.accent : colors.textMuted}
      />
      <View style={styles.rowText}>
        {editing === s.id ? (
          <TextInput
            value={draft}
            onChangeText={(t) => {
              setSelectAll(false);
              setDraft(t);
            }}
            selection={selectAll ? { start: 0, end: draft.length } : undefined}
            onBlur={() => commitRename(s.id)}
            onSubmitEditing={() => commitRename(s.id)}
            autoFocus
            returnKeyType="done"
            style={styles.input}
            accessibilityLabel="schedule name"
          />
        ) : (
          <Text style={styles.name} numberOfLines={1}>
            {s.name}
          </Text>
        )}
        <Text style={styles.sub}>
          {s.planCount} {s.planCount === 1 ? copy.noun : copy.plural}
          {s.active ? ' · in use' : ''}
        </Text>
      </View>
      <IconButton
        name="ellipsis-horizontal-circle-outline"
        size={24}
        color={colors.textMuted}
        onPress={() => menu(s)}
        accessibilityLabel={`${s.name} options`}
      />
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      <ScreenHeader
        left={<IconButton name="chevron-back" size={28} onPress={() => navigation.goBack()} accessibilityLabel="back" />}
        title={copy.title}
      />
      <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
        {schedules.length === 0 ? (
          <EmptyState
            icon="albums-outline"
            title="No schedules yet"
            hint={`A schedule is a block of ${copy.plural} that run as one cycle. Have one built, or start a blank one.`}
          />
        ) : (
          <Text style={styles.hint}>Only the one in use shows up on your days. Switching back and forth loses nothing.</Text>
        )}
        {schedules.map(row)}

        <Pressable onPress={() => navigation.navigate('Onboarding', { only: kind })} style={({ pressed }) => [styles.cta, pressed && styles.pressed]}>
          <Ionicons name="sparkles" size={20} color={colors.text} />
          <Text style={styles.ctaText}>Build me a new schedule</Text>
        </Pressable>
        <Pressable onPress={createBlank} style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}>
          <Ionicons name="add" size={20} color={colors.accent} />
          <Text style={styles.ghostText}>Start a blank one</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xl * 2 },
  hint: { color: colors.textMuted, fontSize: 14, paddingHorizontal: spacing.xs, paddingBottom: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  rowOn: { borderColor: colors.accent },
  rowText: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: 17, fontWeight: '600' },
  input: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
    padding: 0,
    paddingBottom: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.accent,
  },
  sub: { color: colors.textMuted, fontSize: 14 },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 50,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    marginTop: spacing.md,
  },
  ctaText: { color: colors.text, fontSize: 16, fontWeight: '700' },
  ghost: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, height: 44 },
  ghostText: { color: colors.accent, fontSize: 16, fontWeight: '600' },
  pressed: { opacity: 0.75 },
});
