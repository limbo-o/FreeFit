import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing } from '../../theme';

/** The small set of controls the setup flow is built from, so every question looks the same. */

/* ---------------------------------------------------------------- headings */

export function StepHeader({ eyebrow, title, hint }: { eyebrow?: string | null; title: string; hint?: string }) {
  return (
    <View style={styles.header}>
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text> : null}
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** A thin bar rather than dots: the flow grows as modes are picked, and a bar takes that calmly. */
export function ProgressBar({ step, total }: { step: number; total: number }) {
  const width = useRef(new Animated.Value(0)).current;
  // Before any mode is picked the flow has no length yet, so show a sliver rather than a full bar.
  const target = total <= 1 ? 0 : step / (total - 1);
  useEffect(() => {
    Animated.timing(width, { toValue: target, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [target, width]);
  return (
    <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ now: step + 1, min: 1, max: total }}>
      <Animated.View style={[styles.fill, { width: width.interpolate({ inputRange: [0, 1], outputRange: ['6%', '100%'] }) }]} />
    </View>
  );
}

/* ---------------------------------------------------------------- choices */

type ChoiceProps = {
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  onPress: () => void;
  /** Ticks read as "one of several"; a chevron reads as "this takes you onward". */
  multi?: boolean;
  /** Pick exactly one and stay put: a radio, not a chevron, which would promise a next screen. */
  single?: boolean;
};

const trailingIcon = (multi?: boolean, single?: boolean, selected?: boolean): keyof typeof Ionicons.glyphMap => {
  if (multi) return selected ? 'checkmark-circle' : 'ellipse-outline';
  if (single) return selected ? 'radio-button-on' : 'radio-button-off';
  return 'chevron-forward';
};

export function Choice({ title, subtitle, icon, selected, onPress, multi, single }: ChoiceProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={multi ? 'checkbox' : single ? 'radio' : 'button'}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [styles.choice, selected && styles.choiceOn, pressed && styles.pressed]}
    >
      {icon ? (
        <View style={[styles.choiceIcon, selected && styles.choiceIconOn]}>
          <Ionicons name={icon} size={22} color={selected ? colors.text : colors.textMuted} />
        </View>
      ) : null}
      <View style={styles.choiceBody}>
        <Text style={styles.choiceTitle}>{title}</Text>
        {subtitle ? <Text style={styles.choiceSub}>{subtitle}</Text> : null}
      </View>
      <Ionicons name={trailingIcon(multi, single, selected)} size={multi || single ? 24 : 20} color={selected ? colors.accent : colors.textMuted} />
    </Pressable>
  );
}

/* ---------------------------------------------------------------- pills */

export function Pill({ label, selected, onPress, sub }: { label: string; selected: boolean; onPress: () => void; sub?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.pill, selected && styles.pillOn, pressed && styles.pressed]}
    >
      <Text style={[styles.pillText, selected && styles.pillTextOn]}>{label}</Text>
      {sub ? <Text style={[styles.pillSub, selected && styles.pillSubOn]}>{sub}</Text> : null}
    </Pressable>
  );
}

export function PillRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.pillRow}>{children}</View>;
}

/* ---------------------------------------------------------------- numbers */

type NumberFieldProps = {
  label: string;
  unit: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  optional?: boolean;
};

export function NumberField({ label, unit, value, onChange, placeholder, optional }: NumberFieldProps) {
  return (
    <View style={styles.field}>
      <View style={styles.fieldLabels}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {optional ? <Text style={styles.optional}>optional</Text> : null}
      </View>
      <View style={styles.fieldInput}>
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType="numeric"
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          accessibilityLabel={label}
          returnKeyType="done"
        />
        <Text style={styles.unit}>{unit}</Text>
      </View>
    </View>
  );
}

/* ---------------------------------------------------------------- arrow */

/**
 * The nudge that points at whatever the user is meant to tap next. It bobs rather than flashes:
 * motion in the periphery draws the eye without demanding it.
 */
export function BouncingArrow({ label, icon = 'arrow-down' }: { label?: string; icon?: keyof typeof Ionicons.glyphMap }) {
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 620, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 620, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob]);
  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, 12] });
  const opacity = bob.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  return (
    <Animated.View style={[styles.arrow, { opacity, transform: [{ translateY }] }]} pointerEvents="none" accessibilityElementsHidden>
      {label ? <Text style={styles.arrowLabel}>{label}</Text> : null}
      <Ionicons name={icon} size={30} color={colors.accent} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  eyebrow: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.6, lineHeight: 34 },
  hint: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },

  track: { height: 4, borderRadius: 2, backgroundColor: colors.card, marginHorizontal: spacing.lg, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },

  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    marginHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  choiceOn: { borderColor: colors.accent, backgroundColor: colors.cardHeader },
  choiceIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.cardHeader, alignItems: 'center', justifyContent: 'center' },
  choiceIconOn: { backgroundColor: colors.accent },
  choiceBody: { flex: 1, gap: 2 },
  choiceTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  choiceSub: { color: colors.textMuted, fontSize: 14, lineHeight: 19 },

  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg },
  pill: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    minWidth: 76,
  },
  pillOn: { borderColor: colors.accent, backgroundColor: colors.cardHeader },
  pillText: { color: colors.textMuted, fontSize: 16, fontWeight: '700' },
  pillTextOn: { color: colors.text },
  pillSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  pillSubOn: { color: colors.accent },

  field: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  fieldLabels: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  fieldLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  optional: { color: colors.textMuted, fontSize: 13 },
  fieldInput: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.input, borderRadius: radius.md, paddingHorizontal: spacing.md },
  input: { flex: 1, color: colors.text, fontSize: 20, fontWeight: '700', paddingVertical: spacing.md },
  unit: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },

  arrow: { alignItems: 'center', gap: spacing.xs },
  arrowLabel: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.75 },
});
