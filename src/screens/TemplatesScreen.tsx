import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { ScrollViewContainer } from 'react-native-reorderable-list';
import { DraggableCards, DRAG_HOLD_MS } from '../components/DraggableCards';
import { DragHint } from '../components/DragHint';
import { EmptyState } from '../components/EmptyState';
import { IconButton } from '../components/IconButton';
import { confirm, showMenu } from '../components/menu';
import { ScheduleBanner } from '../components/ScheduleBanner';
import { TipTarget } from '../components/TipTarget';
import { resetTips, tipDone } from '../state/tips';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLiveQuery } from '../db/live';
import { createTemplate, deleteTemplate, listTemplates, setOrder, type Template } from '../db/repo/templates';
import { getWorkout } from '../db/repo/workouts';
import { chooseTemplateFor } from '../domain/chooseTemplate';
import { suggestedTemplateForDate } from '../domain/cycle';
import { addDays, todayKey } from '../domain/dates';
import { colors, radius, spacing } from '../theme';

export function TemplatesScreen() {
  const navigation = useNavigation();
  const today = todayKey();
  const [dragging, setDragging] = useState(false);
  const { templates, lockedId, nextId } = useLiveQuery(() => {
    const lockedId = getWorkout(today)?.templateId ?? null;
    // Once today is locked in, "up next" means tomorrow's suggestion.
    const nextId = suggestedTemplateForDate(lockedId === null ? today : addDays(today, 1))?.id ?? null;
    return { templates: listTemplates(), lockedId, nextId: nextId === lockedId ? null : nextId };
  });

  const create = () => {
    const id = createTemplate('New template');
    navigation.navigate('TemplateEditor', { templateId: id, isNew: true });
  };

  const dataMenu = () => {
    tipDone('more');
    showMenu('More', [
      { label: 'Export / import CSV…', onPress: () => navigation.navigate('Data') },
      // Setup is not just a first-run thing: it is also the quickest way to have a fresh plan built.
      { label: 'Build me a plan…', onPress: () => navigation.navigate('Onboarding', { only: 'workout' }) },
      { label: 'About & credits', onPress: () => navigation.navigate('About') },
      // The first-run arrows, from the start: for anyone who skipped them, or wants a refresher.
      { label: 'Show tips again', onPress: resetTips },
    ]);
  };

  const menu = (t: Template) => {
    tipDone('planMenu');
    showMenu(t.name, [
      { label: 'Use today', onPress: () => chooseTemplateFor('workout', today, t.id, t.name) },
      { label: 'Edit', onPress: () => navigation.navigate('TemplateEditor', { templateId: t.id }) },
      {
        label: 'Delete template',
        destructive: true,
        onPress: () => confirm('Delete template?', 'Workouts already logged from it are kept.', 'Delete', () => deleteTemplate(t.id)),
      },
    ]);
  };

  const row = (t: Template, index: number, drag: () => void) => {
    const badge = t.id === lockedId ? 'Today' : t.id === nextId ? 'Up next' : null;
    return (
      <Pressable
        onLongPress={drag}
        delayLongPress={DRAG_HOLD_MS}
        onPress={() => navigation.navigate('TemplateEditor', { templateId: t.id })}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={styles.position}>{index + 1}</Text>
        <View style={styles.rowText}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {t.name}
            </Text>
            {badge ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{badge}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.sub}>
            {t.exerciseCount} exercise{t.exerciseCount === 1 ? '' : 's'}
            {t.autoOrder ? ' · auto order' : ''}
          </Text>
        </View>
        <TipTarget id="planMenu" enabled={index === 0}>
          <IconButton name="ellipsis-horizontal-circle-outline" size={24} color={colors.textMuted} onPress={() => menu(t)} accessibilityLabel={`${t.name} options`} />
        </TipTarget>
        <Ionicons name="chevron-forward" size={20} color={colors.border} />
      </Pressable>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        left={<IconButton name="chevron-back" size={28} onPress={() => navigation.goBack()} accessibilityLabel="back" />}
        title="Templates"
        right={
          <View style={styles.headerButtons}>
            <TipTarget id="more">
              <IconButton name="ellipsis-horizontal-circle-outline" size={26} onPress={dataMenu} accessibilityLabel="more" />
            </TipTarget>
            <IconButton name="add" size={28} onPress={create} accessibilityLabel="new template" />
          </View>
        }
      />
      <ScrollViewContainer contentContainerStyle={styles.list}>
        <ScheduleBanner kind="workout" />
        {templates.length === 0 ? (
          <EmptyState
            icon="list-outline"
            title="No templates"
            hint="Have some built from a few questions, or tap + to write your own."
            action={{ label: 'Build me a plan', onPress: () => navigation.navigate('Onboarding', { only: 'workout' }) }}
          />
        ) : (
          <DragHint dragging={dragging} style={styles.hint} hint="They cycle in this order, one per workout day. Hold one to drag it; ⋯ to use it today." />
        )}
        <DraggableCards
          onDragChange={setDragging}
          onReorder={(ids) => setOrder('templates', ids)}
          cards={templates.map((t, index) => ({ ids: [t.id], render: (_dragging, drag) => row(t, index, drag) }))}
        />
      </ScrollViewContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  list: { paddingBottom: spacing.xl },
  hint: { color: colors.textMuted, fontSize: 13, paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    marginHorizontal: spacing.md,
  },
  pressed: { backgroundColor: colors.cardHeader },
  position: { width: 20, color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  rowText: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { color: colors.text, fontSize: 18, flexShrink: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.sm, backgroundColor: colors.accent },
  badgeText: { color: colors.text, fontSize: 11, fontWeight: '700' },
  sub: { color: colors.textMuted, fontSize: 14 },
});
