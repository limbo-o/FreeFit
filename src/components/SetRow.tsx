import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DRAG_HOLD_MS } from './DraggableCards';
import { formatDuration } from '../domain/dates';
import { timePresets, timeStep, type Measure } from '../domain/measure';
import { isBelowTarget } from '../domain/setTargets';
import type { TipId } from '../domain/tips';
import { colors, spacing } from '../theme';
import { Checkbox } from './Checkbox';
import { DurationStepper } from './DurationStepper';
import { Stepper } from './Stepper';
import { TipTarget } from './TipTarget';

type Props = {
  index: number;
  weight: number;
  reps: number;
  done: boolean;
  /** The template's numbers for this set, when it came from one. */
  targetWeight?: number | null;
  targetReps?: number | null;
  onToggleDone: () => void;
  /** When provided the row is editable: tapping it expands weight/reps steppers. */
  expanded?: boolean;
  onPress?: () => void;
  /** Hold the row: in a draggable list, this lifts the exercise. */
  onLongPress?: () => void;
  onChangeWeight?: (weight: number) => void;
  onChangeReps?: (reps: number) => void;
  onRemove?: () => void;
  /** Hide the tick (template editor). */
  showCheckbox?: boolean;
  /** 'time': `reps` holds seconds, shown as m:ss and edited with a duration stepper. */
  measure?: Measure;
  /** For a timed set's presets: cardio offers minutes, a hold seconds. */
  category?: string;
  /** A timed set can be started from its row: the clock counts down and ticks it at the end. */
  onPlay?: () => void;
  /** Seconds left while this set's clock is running (undefined when it isn't). */
  remaining?: number;
  /** First-run tips this row carries (only the first row of a list does). */
  tips?: { tick?: TipId; play?: TipId; edit?: TipId };
};

const formatWeight = (w: number) => (Number.isInteger(w) ? w.toFixed(1) : String(Math.round(w * 100) / 100));

export function SetRow({
  index,
  weight,
  reps,
  done,
  targetWeight,
  targetReps,
  onToggleDone,
  expanded,
  onPress,
  onLongPress,
  onChangeWeight,
  onChangeReps,
  onRemove,
  showCheckbox = true,
  measure = 'reps',
  category = '',
  onPlay,
  remaining,
  tips,
}: Props) {
  const timed = measure === 'time';
  const running = remaining !== undefined;
  const describe = (t: { weight: number; reps: number }) => (timed ? formatDuration(t.reps) : `${formatWeight(t.weight)} kg × ${t.reps}`);
  const target = targetWeight != null && targetReps != null ? { weight: targetWeight, reps: targetReps } : null;
  // Short of the target: the set stays as logged, but it doesn't move the template on.
  const below = isBelowTarget({ weight, reps }, target);
  const lightWeight = below && target != null && weight < target.weight;
  const shortReps = below && target != null && reps < target.reps;
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={DRAG_HOLD_MS}
        disabled={!onPress && !onLongPress}
        style={({ pressed }) => [styles.row, pressed && onPress && styles.pressed]}
      >
        <Text style={styles.index}>{index + 1}</Text>
        {timed ? (
          <>
            {onPlay ? (
              <TipTarget id={tips?.play ?? 'setPlay'} enabled={!!tips?.play}>
                <Pressable
                  onPress={onPlay}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={running ? `stop set ${index + 1}` : `start the clock for set ${index + 1}`}
                >
                  <Ionicons name={running ? 'stop-circle' : 'play-circle-outline'} size={30} color={running ? colors.accent : colors.textMuted} />
                </Pressable>
              </TipTarget>
            ) : null}
            <TipTarget id={tips?.edit ?? 'setEdit'} enabled={!!tips?.edit} style={styles.value}>
              <Text style={[styles.number, done && styles.doneText, shortReps && styles.shortText, running && styles.runningText]}>
                {formatDuration(running ? remaining : reps)}
              </Text>
              {running ? <Text style={styles.unit}>left</Text> : null}
            </TipTarget>
          </>
        ) : (
          <>
            <TipTarget id={tips?.edit ?? 'setEdit'} enabled={!!tips?.edit} style={styles.value}>
              <Text style={[styles.number, done && styles.doneText, lightWeight && styles.shortText]}>{formatWeight(weight)}</Text>
              <Text style={styles.unit}>kg</Text>
            </TipTarget>
            <View style={styles.value}>
              <Text style={[styles.number, done && styles.doneText, shortReps && styles.shortText]}>{reps}</Text>
              <Text style={styles.unit}>reps</Text>
            </View>
          </>
        )}
        {below ? (
          <Ionicons
            name="close-circle"
            size={18}
            color={colors.red}
            style={styles.cross}
            accessibilityLabel={`below target (${describe(target!)}): kept off the template`}
          />
        ) : null}
        {showCheckbox ? (
          <TipTarget id={tips?.tick ?? 'tick'} enabled={!!tips?.tick}>
            <Checkbox checked={done} onPress={onToggleDone} />
          </TipTarget>
        ) : (
          <View style={styles.checkboxSpacer} />
        )}
      </Pressable>
      {expanded && onChangeReps && (timed || onChangeWeight) ? (
        <View style={styles.editor}>
          {timed ? (
            <DurationStepper seconds={reps} onChange={onChangeReps} step={timeStep(reps)} min={5} presets={timePresets(reps, category)} />
          ) : (
            <View style={styles.steppers}>
              <Stepper label="Weight (kg)" value={weight} step={2.5} decimals={2} onChange={onChangeWeight!} />
              <Stepper label="Reps" value={reps} step={1} onChange={onChangeReps} />
            </View>
          )}
          {target ? (
            <Text style={[styles.targetNote, below && styles.shortText]}>
              {below ? `Below ${describe(target)}: the template keeps its target` : `Target ${describe(target)}`}
            </Text>
          ) : null}
          {onRemove ? (
            <Pressable onPress={onRemove} hitSlop={8} style={styles.remove} accessibilityLabel={`remove set ${index + 1}`}>
              <Ionicons name="trash-outline" size={18} color={colors.red} />
              <Text style={styles.removeText}>Remove set</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  pressed: { backgroundColor: colors.cardHeader },
  cross: { marginRight: 2 },
  shortText: { color: colors.red },
  targetNote: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  checkboxSpacer: { width: 8 },
  index: { width: 24, color: colors.textMuted, fontSize: 17, fontWeight: '600' },
  value: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'flex-end', gap: 4 },
  number: { color: colors.text, fontSize: 22, fontWeight: '600' },
  doneText: { color: colors.accent },
  runningText: { color: colors.accent, fontVariant: ['tabular-nums'] },
  unit: { color: colors.textMuted, fontSize: 15 },
  editor: {
    backgroundColor: colors.bg,
    paddingVertical: spacing.md,
    gap: spacing.md,
    alignItems: 'center',
  },
  steppers: { flexDirection: 'row', justifyContent: 'space-evenly', width: '100%' },
  remove: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  removeText: { color: colors.red, fontSize: 15 },
});
