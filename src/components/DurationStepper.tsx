import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatDuration, parseDuration } from '../domain/dates';
import { colors, radius, spacing } from '../theme';

type Props = {
  seconds: number;
  onChange: (seconds: number) => void;
  step?: number;
  min?: number;
  presets?: number[];
  large?: boolean;
};

/** m:ss picker with ±step buttons, a typeable value and optional preset chips. */
export function DurationStepper({ seconds, onChange, step = 15, min = 5, presets, large }: Props) {
  // `seconds` often comes back from the database a render later than a quick second tap, so the
  // buttons step from what was last written rather than from the last render.
  const latest = useRef(seconds);
  latest.current = seconds;
  // While typing, the box keeps exactly what was typed; the stored value follows whenever it parses.
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const set = (n: number) => {
    latest.current = Math.max(min, Math.round(n));
    onChange(latest.current);
    // A button or preset pressed mid-edit replaces what was typed, or the box would lag behind.
    if (editing) setText(formatDuration(latest.current));
  };

  const type = (next: string) => {
    setText(next);
    const parsed = parseDuration(next);
    if (parsed !== null && parsed >= min) onChange(parsed);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable onPress={() => set(latest.current - step)} hitSlop={6} accessibilityLabel="less time" style={({ pressed }) => [styles.btn, large && styles.btnLarge, pressed && styles.pressed]}>
          <Text style={styles.btnText}>−</Text>
        </Pressable>
        <TextInput
          value={editing ? text : formatDuration(seconds)}
          onChangeText={type}
          onFocus={() => {
            // Start from the current value in m:ss so a small edit doesn't mean retyping it.
            setText(formatDuration(seconds));
            setEditing(true);
          }}
          onBlur={() => {
            setEditing(false);
            const parsed = parseDuration(text);
            if (parsed === null || parsed < min) onChange(Math.max(min, seconds));
          }}
          keyboardType="numbers-and-punctuation"
          selectTextOnFocus
          returnKeyType="done"
          accessibilityLabel="duration, minutes and seconds"
          style={[styles.value, large && styles.valueLarge]}
        />
        <Pressable onPress={() => set(latest.current + step)} hitSlop={6} accessibilityLabel="more time" style={({ pressed }) => [styles.btn, large && styles.btnLarge, pressed && styles.pressed]}>
          <Text style={styles.btnText}>+</Text>
        </Pressable>
      </View>
      {presets ? (
        <View style={styles.presets}>
          {presets.map((p) => (
            <Pressable key={p} onPress={() => set(p)} style={({ pressed }) => [styles.preset, p === seconds && styles.presetActive, pressed && styles.pressed]}>
              <Text style={[styles.presetText, p === seconds && styles.presetTextActive]}>{formatDuration(p)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  btn: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  btnLarge: { width: 56, height: 56 },
  pressed: { opacity: 0.6 },
  btnText: { color: colors.text, fontSize: 26, lineHeight: 30, fontWeight: '600' },
  value: { minWidth: 90, textAlign: 'center', color: colors.text, fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  valueLarge: { minWidth: 150, fontSize: 56 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  preset: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: 'transparent' },
  presetActive: { borderColor: colors.accent, backgroundColor: colors.cardHeader },
  presetText: { color: colors.text, fontSize: 15 },
  presetTextActive: { color: colors.accent },
});
