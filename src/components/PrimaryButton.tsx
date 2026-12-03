import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, spacing } from '../theme';

type Props = {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: 'primary' | 'secondary' | 'danger';
};

export function PrimaryButton({ label, onPress, icon, variant = 'primary' }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.btn, styles[variant], pressed && styles.pressed]}
    >
      {icon ? <Ionicons name={icon} size={20} color={variant === 'danger' ? colors.red : colors.text} /> : null}
      <Text style={[styles.label, variant === 'danger' && { color: colors.red }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 48,
    borderRadius: radius.md,
    marginHorizontal: spacing.md,
  },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.card },
  danger: { backgroundColor: colors.card },
  pressed: { opacity: 0.7 },
  label: { color: colors.text, fontSize: 17, fontWeight: '600' },
});
