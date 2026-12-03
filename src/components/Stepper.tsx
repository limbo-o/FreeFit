import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius } from '../theme';

type Props = {
  value: number;
  step: number;
  onChange: (value: number) => void;
  min?: number;
  decimals?: number;
  label?: string;
};

const round = (n: number, decimals: number) => Math.round(n * 10 ** decimals) / 10 ** decimals;

/**
 * −/+ stepper with a typeable centre. Every valid keystroke is written through immediately so
 * nothing is lost if the row collapses mid-edit; the text is only re-formatted from the value
 * once the field loses focus, so a half-typed "21." isn't clobbered.
 */
export function Stepper({ value, step, onChange, min = 0, decimals = 0, label }: Props) {
  const format = (n: number) => (decimals > 0 ? String(round(n, decimals)) : String(Math.round(n)));
  const parse = (t: string) => {
    const n = parseFloat(t.replace(',', '.'));
    return Number.isFinite(n) ? Math.max(min, n) : null;
  };

  const [text, setText] = useState(format(value));
  const [focused, setFocused] = useState(false);
  /**
   * The value as of the last thing the user did, updated synchronously. `text` and `value` only
   * catch up on the next render, so a second tap landing before that render used to read the same
   * stale number as the first and silently lose a step: three quick taps on +2.5 gave 5.0.
   */
  const latest = useRef(value);
  useEffect(() => {
    if (!focused) {
      setText(format(value));
      latest.current = value;
    }
  }, [value, focused]); // eslint-disable-line react-hooks/exhaustive-deps

  const onChangeText = (t: string) => {
    setText(t);
    const n = parse(t);
    if (n !== null) {
      latest.current = round(n, decimals);
      onChange(latest.current);
    }
  };

  const nudge = (delta: number) => {
    const n = round(Math.max(min, latest.current + delta), decimals);
    latest.current = n;
    setText(format(n));
    onChange(n);
  };

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.row}>
        <Pressable
          onPress={() => nudge(-step)}
          hitSlop={6}
          accessibilityLabel={`decrease ${label ?? ''}`}
          style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
        >
          <Text style={styles.btnText}>−</Text>
        </Pressable>
        <TextInput
          value={text}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
          selectTextOnFocus
          style={styles.input}
        />
        <Pressable
          onPress={() => nudge(step)}
          hitSlop={6}
          accessibilityLabel={`increase ${label ?? ''}`}
          style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
        >
          <Text style={styles.btnText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 4 },
  label: { color: colors.textMuted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  btnText: { color: colors.text, fontSize: 26, lineHeight: 30, fontWeight: '600' },
  input: {
    minWidth: 76,
    textAlign: 'center',
    color: colors.text,
    fontSize: 24,
    fontWeight: '600',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
