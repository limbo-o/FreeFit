import { Ionicons } from '@expo/vector-icons';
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
import { tipDone } from '../state/tips';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLiveQuery } from '../db/live';
import {
  createHiitTemplate,
  deleteHiitTemplate,
  getHiitSession,
  listHiitTemplates,
  type HiitTemplate,
} from '../db/repo/hiit';
import { setOrder } from '../db/repo/templates';
import { chooseTemplateFor } from '../domain/chooseTemplate';
import { suggestedHiitTemplateForDate } from '../domain/cycle';
import { addDays, todayKey } from '../domain/dates';
import type { RootScreenProps } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

export function HiitTemplatesScreen({ navigation }: RootScreenProps<'HiitTemplates'>) {
  const today = todayKey();
  const [dragging, setDragging] = useState(false);
  const { templates, lockedId, nextId } = useLiveQuery(() => {
    const lockedId = getHiitSession(today)?.templateId ?? null;
    const nextId = suggestedHiitTemplateForDate(lockedId === null ? today : addDays(today, 1))?.id ?? null;
    return { templates: listHiitTemplates(), lockedId, nextId: nextId === lockedId ? null : nextId };
  });

  const generate = () => navigation.navigate('Onboarding', { only: 'hiit' });

  const create = () => {
    const id = createHiitTemplate('New routine');
    navigation.navigate('HiitTemplateEditor', { templateId: id, isNew: true });
  };

  const menu = (t: HiitTemplate) => {
    tipDone('planMenu');
    showMenu(t.name, [
      { label: 'Use today', onPress: () => chooseTemplateFor('hiit', today, t.id, t.name) },
      { label: 'Edit', onPress: () => navigation.navigate('HiitTemplateEditor', { templateId: t.id }) },
      {
        label: 'Delete routine',
        destructive: true,
        onPress: () => confirm('Delete routine?', 'Days already logged from it are kept.', 'Delete', () => deleteHiitTemplate(t.id)),
      },
    ]);
  };

  const row = (t: HiitTemplate, index: number, drag: () => void) => {
    const badge = t.id === lockedId ? 'Today' : t.id === nextId ? 'Up next' : null;
    return (
      <Pressable
        onLongPress={drag}
        delayLongPress={DRAG_HOLD_MS}
        onPress={() => navigation.navigate('HiitTemplateEditor', { templateId: t.id })}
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
            {t.itemCount} block{t.itemCount === 1 ? '' : 's'}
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
        title="Cardio Routines"
        right={
          <View style={styles.headerActions}>
            <IconButton
              name="sparkles-outline"
              size={24}
              color={colors.textMuted}
              onPress={generate}
              accessibilityLabel="build me a plan"
            />
            <IconButton name="add" size={28} onPress={create} accessibilityLabel="new routine" />
          </View>
        }
      />
      <ScrollViewContainer contentContainerStyle={styles.list}>
        <ScheduleBanner kind="hiit" />
        {templates.length === 0 ? (
          <EmptyState
            icon="fitness-outline"
            title="No routines"
            hint="Have some built from a few questions, or tap + to write your own."
            action={{ label: 'Build me a plan', onPress: generate }}
          />
        ) : (
          <DragHint dragging={dragging} style={styles.hint} hint="They cycle in this order, one per day. Hold one to drag it; ⋯ to use it today." />
        )}
        <DraggableCards
          onDragChange={setDragging}
          onReorder={(ids) => setOrder('hiit_templates', ids)}
          cards={templates.map((t, index) => ({ ids: [t.id], render: (_dragging, drag) => row(t, index, drag) }))}
        />
      </ScrollViewContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  screen: { flex: 1, backgroundColor: colors.bg },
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
