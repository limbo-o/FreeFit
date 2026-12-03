import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { TipId } from '../domain/tips';
import { colors, spacing } from '../theme';
import { TipTarget } from './TipTarget';

type Action = { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void };

type Props = {
  /** The picture across the top: an illustration or a photo, filling the space. */
  art: ReactNode;
  /** A small tag over the picture ("GPS", "LIVE"). */
  tag?: { label: string; live?: boolean };
  title: string;
  subtitle?: string;
  /** Extra content between the words and the button (a row of numbers, say). */
  children?: ReactNode;
  action: Action;
  /** A quieter link under the button. */
  secondary?: Action;
  /** The first-run tip this card carries, if any. */
  tip?: TipId;
};

/**
 * The big feature card: a picture across the top fading into the card, a headline, and one
 * obvious button. Used for a run or ride while it records, and meant for anything that deserves
 * to be the first thing on a tab for a while (not for a permanent fixture: that crowds the tab).
 */
export function HeroCard({ art, tag, title, subtitle, children, action, secondary, tip }: Props) {
  return (
    <TipTarget id={tip ?? 'runStart'} enabled={!!tip} style={styles.outer}>
      <View style={styles.card}>
        <View style={styles.art}>
          {art}
          <LinearGradient colors={['transparent', colors.card]} locations={[0.45, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
          {tag ? (
            <View style={styles.tag}>
              {tag.live ? <View style={styles.liveDot} /> : null}
              <Text style={styles.tagText}>{tag.label}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          {children}
          <Pressable
            onPress={action.onPress}
            accessibilityRole="button"
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            {action.icon ? <Ionicons name={action.icon} size={20} color={colors.text} /> : null}
            <Text style={styles.buttonText}>{action.label}</Text>
          </Pressable>
          {secondary ? (
            <Pressable onPress={secondary.onPress} hitSlop={8} accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
              <Text style={styles.secondaryText}>{secondary.label}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.accent} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </TipTarget>
  );
}

const styles = StyleSheet.create({
  // The margin sits on the outside so a first-run tip's ring hugs the card itself.
  outer: { marginHorizontal: spacing.md },
  card: {
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  art: { height: 150 },
  tag: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.red },
  tagText: { color: colors.text, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.sm, marginTop: -spacing.md },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  button: {
    marginTop: spacing.sm,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  buttonText: { color: colors.text, fontSize: 18, fontWeight: '700' },
  secondary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: spacing.xs },
  secondaryText: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.75 },
});
