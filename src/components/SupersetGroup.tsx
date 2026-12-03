import { Ionicons } from '@expo/vector-icons';
import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, FADED_OPACITY, radius, spacing } from '../theme';

type Props = {
  /** Text after the label, e.g. the superset rest length. */
  sub?: string;
  /** Suggested-but-not-locked-in look (fade the bracket, not the cards inside, so it isn't applied twice). */
  faded?: boolean;
  children: ReactNode;
};

/** Bracket drawn around the cards of a superset so the pair reads as one back-to-back unit. */
export function SupersetGroup({ sub, faded, children }: Props) {
  return (
    <View style={[styles.wrap, faded && { opacity: FADED_OPACITY }]}>
      <View style={styles.label}>
        <Ionicons name="link" size={14} color={colors.accent} />
        <Text style={styles.labelText}>Superset</Text>
        {sub ? <Text style={styles.sub}>· {sub}</Text> : null}
      </View>
      <View style={styles.cards}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: spacing.md,
    padding: spacing.xs,
    borderRadius: radius.md + spacing.xs,
    borderWidth: 1,
    borderColor: colors.accent,
    gap: spacing.xs,
  },
  label: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sm, paddingTop: 4 },
  labelText: { color: colors.accent, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  sub: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  cards: { gap: spacing.xs },
});
