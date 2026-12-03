import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { ScrollViewContainer } from 'react-native-reorderable-list';
import { DraggableCards } from '../components/DraggableCards';
import { DragHint } from '../components/DragHint';
import { RunQuickStart, RunsOnDay } from '../components/RunCard';
import { TipTarget } from '../components/TipTarget';
import { AddRow } from '../components/AddRow';
import { DateNav } from '../components/DateNav';
import { DayTitle } from '../components/DayTitle';
import { EmptyState } from '../components/EmptyState';
import { HiitRow } from '../components/HiitRow';
import { showMenu } from '../components/menu';
import { ScreenHeader } from '../components/ScreenHeader';
import { HeaderLeft } from '../components/HeaderLeft';
import { TimerButton } from '../components/TimerButton';
import { useLiveQuery } from '../db/live';
import { runsOn } from '../db/repo/runs';
import {
  getHiitItems,
  getHiitSession,
  getHiitTemplateItems,
  listHiitTemplates,
  lockInHiitTemplate,
  removeHiitItem,
  setHiitProgress,
  type HiitBlock,
} from '../db/repo/hiit';
import { setOrder } from '../db/repo/templates';
import { chooseTemplateFor } from '../domain/chooseTemplate';
import { suggestedHiitTemplateForDate } from '../domain/cycle';
import { todayKey } from '../domain/dates';
import { segmentsFor } from '../domain/hiit';
import { useSelectedDate } from '../state/selectedDate';
import { tipDone } from '../state/tips';
import { colors, radius, spacing } from '../theme';
import { startSequence, stopTimer, useTimer } from '../timer/store';

const tagFor = (id: number) => `hiit:${id}`;

export function HiitDayScreen() {
  const navigation = useNavigation();
  const date = useSelectedDate();
  const timer = useTimer();
  const isToday = date === todayKey();
  const [dragging, setDragging] = useState(false);

  const { session, items, suggestion, suggestedItems, templateCount, runCount } = useLiveQuery(() => {
    const session = getHiitSession(date);
    const items = session ? getHiitItems(session.id) : [];
    const suggestion = isToday && !session?.templateId ? suggestedHiitTemplateForDate(date) : null;
    return {
      session,
      items,
      suggestion,
      suggestedItems: suggestion ? getHiitTemplateItems(suggestion.id) : [],
      templateCount: listHiitTemplates().length,
      // A day with a run or ride on it isn't a day with no cardio.
      runCount: runsOn(date).length,
    };
  }, [date, isToday]);

  /** The banner doubles as a picker until the day is locked in. */
  const pickTemplate = () => {
    const others = listHiitTemplates().filter((t) => t.id !== suggestion?.id);
    if (others.length === 0) return;
    showMenu(
      'Routine for today',
      others.map((t) => ({ label: t.name, onPress: () => chooseTemplateFor('hiit', date, t.id, t.name) })),
    );
  };

  const activeId = timer.running && timer.tag?.startsWith('hiit:') ? Number(timer.tag.slice(5)) : null;

  /**
   * Tap on a block: run its remaining rounds as one sequence (work → beep → rest → beep …).
   * Each finished work interval is saved as a completed round, so stopping keeps the progress
   * and the next tap resumes from there. Tapping the running block stops it.
   */
  const run = (block: HiitBlock) => {
    tipDone('hiitPlay');
    if (activeId === block.id) {
      stopTimer();
      // Nothing persisted yet → treat like un-ticking, so a lock-in you back out of is reversed.
      if (block.roundsDone === 0 && !block.done) setHiitProgress(block.id, 0, false);
      return;
    }
    const segs = segmentsFor(block);
    if (segs.length === 0) {
      setHiitProgress(block.id, block.rounds, true);
      return;
    }
    startSequence(segs, {
      tag: tagFor(block.id),
      subject: block.name,
      title: `${block.name} done`,
      onSegment: (i) => {
        if (segs[i].kind === 'work') setHiitProgress(block.id, segs[i].round, false);
      },
      onComplete: () => setHiitProgress(block.id, block.rounds, true),
    });
  };

  const lockInAndRun = (index: number) => {
    if (!suggestion) return;
    const ids = lockInHiitTemplate(date, suggestion.id);
    const item = suggestedItems[index];
    if (ids[index] !== undefined) run({ ...item, id: ids[index], roundsDone: 0, done: false });
  };

  const itemMenu = (block: HiitBlock) =>
    showMenu(block.name, [
      { label: 'Edit block', onPress: () => navigation.navigate('HiitBlockForm', { target: { kind: 'day', date }, itemId: block.id }) },
      ...(block.roundsDone > 0 || block.done ? [{ label: 'Reset progress', onPress: () => setHiitProgress(block.id, 0, false) }] : []),
      { label: 'Remove', destructive: true, onPress: () => removeHiitItem(block.id) },
    ]);

  return (
    <View style={styles.screen}>
      <ScreenHeader
        left={<HeaderLeft onPlans={() => navigation.navigate('HiitTemplates')} plansLabel="cardio routines" />}
        title={<DayTitle kind="hiit" />}
        right={<TimerButton />}
      />
      <DateNav />

      <ScrollViewContainer contentContainerStyle={styles.content}>
        <RunQuickStart date={date} />

        {session?.templateName ? (
          <View style={styles.banner}>
            <Ionicons name="lock-closed" size={14} color={colors.textMuted} />
            <Text style={styles.bannerText}>
              <Text style={styles.bannerName}>{session.templateName}</Text> locked in · tap a block to start
            </Text>
          </View>
        ) : null}

        {items.length > 0 ? (
          <DraggableCards
            onDragChange={(on) => {
              if (on) tipDone('itemHold');
              setDragging(on);
            }}
            onReorder={(ids) => setOrder('hiit_items', ids)}
            cards={items.map((block, index) => ({
              ids: [block.id],
              onHold: () => {
                tipDone('itemHold');
                itemMenu(block);
              },
              render: (_dragging, drag) => (
                <TipTarget id="hiitPlay" enabled={index === 0} style={styles.card}>
                  <TipTarget id="itemHold" enabled={index === 0}>
                    <HiitRow
                      onLongPress={drag}
                      block={block}
                      active={activeId === block.id ? timer : undefined}
                      onPress={() => run(block)}
                      onToggleDone={() => setHiitProgress(block.id, block.done ? 0 : block.rounds, !block.done)}
                      onMenu={() => itemMenu(block)}
                    />
                  </TipTarget>
                </TipTarget>
              ),
            }))}
          />
        ) : null}

        {suggestion ? (
          <>
            <Pressable
              onPress={pickTemplate}
              accessibilityRole="button"
              accessibilityLabel="change today's routine"
              style={({ pressed }) => [styles.banner, pressed && styles.bannerPressed]}
            >
              <Ionicons name="arrow-forward-circle" size={16} color={colors.accent} />
              <Text style={styles.bannerText}>
                Up next: <Text style={styles.bannerName}>{suggestion.name}</Text> · tap a block to start
              </Text>
              {templateCount > 1 ? <Ionicons name="swap-horizontal" size={18} color={colors.accent} /> : null}
            </Pressable>
            {suggestedItems.length === 0 ? (
              <EmptyState icon="fitness-outline" title={`"${suggestion.name}" is empty`} hint="Add blocks from the routines screen." />
            ) : (
              <View style={styles.card}>
                {suggestedItems.map((block, index) => (
                  <TipTarget key={`t${block.id}`} id="hiitPlay" enabled={index === 0}>
                    <HiitRow block={block} faded onPress={() => lockInAndRun(index)} />
                  </TipTarget>
                ))}
              </View>
            )}
          </>
        ) : null}

        {items.length === 0 && !suggestion ? (
          templateCount === 0 && isToday ? (
            <EmptyState
              icon="fitness-outline"
              title="No cardio routines yet"
              hint="Have some built from a few questions, or tap the list icon (top left) to write your own."
              action={{ label: 'Build me a plan', onPress: () => navigation.navigate('Onboarding', { only: 'hiit' }) }}
            />
          ) : (
            runCount === 0 ? <EmptyState icon="bed-outline" title="No cardio logged" hint="Add a block below." /> : null
          )
        ) : null}

        <RunsOnDay date={date} />

        <AddRow label="Add block" onAdd={() => navigation.navigate('HiitExercisePicker', { target: { kind: 'day', date } })} />
        {items.length > 1 ? (
          <DragHint dragging={dragging} style={styles.dragHint} hint="Hold a block to drag it into place, or hold and let go for its options." />
        ) : null}
      </ScrollViewContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingVertical: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
  },
  bannerText: { flex: 1, color: colors.textMuted, fontSize: 14 },
  bannerPressed: { backgroundColor: colors.cardHeader },
  dragHint: { color: colors.textMuted, fontSize: 13, textAlign: 'center', paddingHorizontal: spacing.md },
  bannerName: { color: colors.text, fontWeight: '700' },
  card: { backgroundColor: colors.card, borderRadius: radius.md, marginHorizontal: spacing.md, overflow: 'hidden' },
});
