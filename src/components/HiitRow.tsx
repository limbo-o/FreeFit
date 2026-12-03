import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DRAG_HOLD_MS } from './DraggableCards';
import type { HiitBlock } from '../db/repo/hiit';
import { blockSeconds, remainingSeconds } from '../db/repo/hiit';
import { formatDuration } from '../domain/dates';
import { describeBlock } from '../domain/hiit';
import { colors, spacing } from '../theme';
import type { TimerSnapshot } from '../timer/store';
import { Checkbox } from './Checkbox';

type Props = {
  block: HiitBlock;
  /** The live timer when it's running this block; undefined otherwise. */
  active?: TimerSnapshot;
  faded?: boolean;
  onPress: () => void;
  onToggleDone?: () => void;
  onMenu?: () => void;
  /** Hold the row: in a draggable list, this lifts it (and a hold without moving opens the menu there). */
  onLongPress?: () => void;
};

/** One HIIT block: tap to run it (resuming after completed rounds), tick to mark it done by hand. */
export function HiitRow({ block, active, faded, onPress, onToggleDone, onMenu, onLongPress }: Props) {
  const running = !!active;
  const progress = active ? 1 - active.remaining / active.duration : 0;
  const isRest = active?.kind === 'rest';
  const partial = !running && !block.done && block.roundsDone > 0;
  const sub = partial ? `${describeBlock(block)} · ${block.roundsDone}/${block.rounds} done, tap to continue` : describeBlock(block);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress ?? onMenu}
      delayLongPress={onLongPress ? DRAG_HOLD_MS : 350}
      accessibilityRole="button"
      accessibilityLabel={`${block.name}, ${sub}`}
      style={({ pressed }) => [styles.row, running && styles.rowActive, faded && styles.faded, pressed && styles.pressed]}
    >
      {running ? <View style={[styles.progress, isRest && styles.progressRest, { width: `${Math.round(progress * 100)}%` }]} /> : null}
      <Ionicons name={running ? 'pause-circle' : 'play-circle-outline'} size={28} color={running ? (isRest ? colors.accent : colors.green) : colors.textMuted} />
      <View style={styles.text}>
        <Text style={[styles.name, block.done && styles.nameDone]} numberOfLines={2}>
          {block.name}
        </Text>
        <Text style={styles.sub} numberOfLines={2}>
          {sub}
        </Text>
      </View>
      <View style={styles.timeWrap}>
        {running ? <Text style={[styles.side, isRest ? styles.sideRest : styles.sideWork]}>{active.label}</Text> : null}
        <Text style={[styles.time, running && (isRest ? styles.timeRest : styles.timeWork)]}>
          {formatDuration(running ? active.remaining : partial ? remainingSeconds(block) : blockSeconds(block))}
        </Text>
      </View>
      {onToggleDone ? <Checkbox checked={block.done} onPress={onToggleDone} /> : <View style={styles.spacer} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    overflow: 'hidden',
  },
  rowActive: { backgroundColor: colors.cardHeader },
  faded: { opacity: 0.4 },
  pressed: { backgroundColor: colors.cardHeader },
  progress: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.green, opacity: 0.18 },
  progressRest: { backgroundColor: colors.accent },
  text: { flex: 1, gap: 3 },
  name: { color: colors.text, fontSize: 17 },
  nameDone: { color: colors.textMuted, textDecorationLine: 'line-through' },
  sub: { color: colors.textMuted, fontSize: 13 },
  timeWrap: { alignItems: 'flex-end' },
  side: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  sideWork: { color: colors.green },
  sideRest: { color: colors.accent },
  time: { color: colors.textMuted, fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  timeWork: { color: colors.green },
  timeRest: { color: colors.accent },
  spacer: { width: 8 },
});
