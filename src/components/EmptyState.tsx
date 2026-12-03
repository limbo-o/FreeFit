import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../theme';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint?: string;
  /** Tighter spacing for use inside a card. */
  compact?: boolean;
  /** Offered right where the gap is, so an empty screen is never a dead end. */
  action?: { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress: () => void };
};

export function EmptyState({ icon, title, hint, compact, action }: Props) {
  return (
    <View style={[styles.wrap, compact && styles.compact]}>
      <Ionicons name={icon} size={compact ? 28 : 40} color={colors.textMuted} />
      <Text style={styles.title}>{title}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Ionicons name={action.icon ?? 'sparkles'} size={18} color={colors.text} />
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl, marginTop: spacing.xl },
  compact: { padding: spacing.md, marginTop: 0, gap: spacing.xs },
  title: { color: colors.text, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  hint: { color: colors.textMuted, fontSize: 15, textAlign: 'center' },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
  },
  actionText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  pressed: { opacity: 0.75 },
});
