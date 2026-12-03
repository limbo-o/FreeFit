import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DRAG_HOLD_MS } from './DraggableCards';
import { formatDuration } from '../domain/dates';
import { colors, radius, spacing } from '../theme';
import { BodyMap } from './BodyMap';
import { Checkbox } from './Checkbox';
import { stretchMusclesFor } from '../domain/muscles';

type Props = {
  name: string;
  /** Body-part colour dot shown before the name. */
  color?: string;
  /** Body part, so the figure can light up what the stretch lengthens. */
  area?: string;
  seconds: number;
  /** > 0 → counted, not held: the row says "N reps · tap when done". */
  reps?: number;
  twoSided?: boolean;
  done?: boolean;
  /** Two-sided only: the first side is finished and the next tap runs the other. */
  sideDone?: boolean;
  /** Seconds left when this row's timer is running; undefined otherwise. */
  remaining?: number;
  /** Which side is being held while a two-sided stretch runs. */
  side?: 'Right' | 'Left';
  faded?: boolean;
  onPress: () => void;
  onToggleDone?: () => void;
  onMenu?: () => void;
  /** Hold the row: in a draggable list, this lifts it (and a hold without moving opens the menu there). */
  onLongPress?: () => void;
};

/** One stretch: tap to start its timer, tick to mark it done by hand. */
export function StretchRow({ name, color, area, seconds, reps = 0, twoSided, done, sideDone, remaining, side, faded, onPress, onToggleDone, onMenu, onLongPress }: Props) {
  const counted = reps > 0;
  const active = remaining !== undefined;
  const perSide = Math.round(seconds / 2);
  const progress = active ? 1 - remaining / (twoSided ? perSide : seconds) : 0;
  // Half-done two-sided stretch: show the side that's still to go rather than the total.
  const awaitingRight = !!twoSided && !!sideDone && !done && !active;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress ?? onMenu}
      delayLongPress={onLongPress ? DRAG_HOLD_MS : 350}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${formatDuration(seconds)}`}
      style={({ pressed }) => [styles.row, active && styles.rowActive, faded && styles.faded, pressed && styles.pressed]}
    >
      {active ? <View style={[styles.progress, { width: `${Math.round(progress * 100)}%` }]} /> : null}
      <Ionicons
        name={counted ? (done ? 'checkmark-circle-outline' : 'repeat') : active ? 'pause-circle' : 'play-circle-outline'}
        size={28}
        color={active ? colors.accent : colors.textMuted}
      />
      {/* What the stretch lengthens, lit on a figure. */}
      <View style={styles.map}>
        <BodyMap worked={stretchMusclesFor(name, area)} size={54} />
      </View>
      <View style={styles.text}>
        <View style={styles.nameRow}>
          {color ? <View style={[styles.areaDot, { backgroundColor: color }]} /> : null}
          <Text style={[styles.name, done && styles.nameDone]} numberOfLines={2}>
            {name}
          </Text>
        </View>
        {twoSided || counted ? (
          <View style={styles.sub}>
            {twoSided ? (
              <View style={styles.tag}>
                <Text style={styles.tagText}>L / R</Text>
              </View>
            ) : null}
            <Text style={styles.subText}>
              {awaitingRight
                ? 'Left done · tap for right'
                : counted
                  ? `${reps} reps${twoSided ? ' per side' : ''} · tap when done`
                  : `${formatDuration(perSide)} per side`}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.timeWrap}>
        {active && side ? <Text style={styles.side}>{side}</Text> : null}
        {awaitingRight ? <Text style={[styles.side, styles.sideMuted]}>Right</Text> : null}
        <Text style={[styles.time, active && styles.timeActive]}>
          {counted ? `×${reps}` : formatDuration(active ? remaining : awaitingRight ? perSide : seconds)}
        </Text>
      </View>
      {onToggleDone ? <Checkbox checked={!!done} onPress={onToggleDone} /> : <View style={styles.spacer} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  map: { width: 32, alignItems: 'center' },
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
  progress: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.accent, opacity: 0.18 },
  text: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  areaDot: { width: 8, height: 8, borderRadius: 4 },
  name: { color: colors.text, fontSize: 17, flexShrink: 1 },
  nameDone: { color: colors.textMuted, textDecorationLine: 'line-through' },
  sub: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.sm, backgroundColor: colors.bg },
  tagText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  subText: { color: colors.textMuted, fontSize: 13, flexShrink: 1 },
  timeWrap: { alignItems: 'flex-end' },
  side: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  sideMuted: { color: colors.textMuted },
  time: { color: colors.textMuted, fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  timeActive: { color: colors.accent },
  spacer: { width: 8 },
});
