import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import { colors } from '../theme';

type Props = {
  name: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  color?: string;
  size?: number;
  filled?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
};

export function IconButton({
  name,
  onPress,
  color = colors.text,
  size = 24,
  filled = false,
  disabled = false,
  accessibilityLabel,
}: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? name}
      style={({ pressed }) => [
        styles.btn,
        filled && styles.filled,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Ionicons name={name} size={size} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  filled: { backgroundColor: colors.cardHeader },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.3 },
});
