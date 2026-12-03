import { ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../theme';

type Props = {
  title: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  /** Sheet-presented screens sit below the status bar already, so skip the safe-area inset. */
  modal?: boolean;
};

/** Custom header used by every screen so the day-nav header and stack headers look alike. */
export function ScreenHeader({ title, left, right, modal }: Props) {
  const insets = useSafeAreaInsets();
  const top = Platform.OS === 'ios' && modal ? spacing.md : insets.top + spacing.sm;
  return (
    <View style={[styles.wrap, { paddingTop: top }]}>
      <View style={styles.side}>{left}</View>
      <View style={styles.center}>
        {typeof title === 'string' ? (
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        ) : (
          title
        )}
      </View>
      <View style={[styles.side, styles.rightSide]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.bg,
  },
  side: { minWidth: 56, height: 40, flexDirection: 'row', alignItems: 'center', gap: 4 },
  rightSide: { justifyContent: 'flex-end' },
  center: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
});
