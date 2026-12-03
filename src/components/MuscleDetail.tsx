import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { BodyMap } from './BodyMap';
import { lookFor, MUSCLE_LABELS, musclesFor, type Implement } from '../domain/muscles';
import { colors, radius, spacing } from '../theme';

/**
 * The full "what is this" panel: both sides of the body with the worked muscles lit, the same
 * information written out, and the kit it needs.
 *
 * The equipment is named rather than drawn into the figure's hands. The body is traced anatomy
 * in a fixed stance (see `BodyMap`), so it cannot be posed to hold anything, and a dumbbell
 * floating beside a standing figure reads worse than the word does.
 */

const KIT: Record<Implement, { label: string; icon: keyof typeof Ionicons.glyphMap } | null> = {
  none: { label: 'Bodyweight', icon: 'body-outline' },
  dumbbell: { label: 'Dumbbells', icon: 'barbell-outline' },
  barbell: { label: 'Barbell', icon: 'barbell-outline' },
  kettlebell: { label: 'Kettlebell', icon: 'barbell-outline' },
  cable: { label: 'Cable machine', icon: 'git-commit-outline' },
  machine: { label: 'Machine', icon: 'hardware-chip-outline' },
  band: { label: 'Resistance band', icon: 'git-commit-outline' },
  pullupBar: { label: 'Pull-up bar', icon: 'remove-outline' },
};

export function MuscleDetail({ name, category }: { name: string; category?: string }) {
  const worked = musclesFor(name, category);
  if (worked.primary.length === 0) return null;
  const kit = KIT[lookFor(name).implement];

  return (
    <View style={styles.card}>
      <BodyMap worked={worked} size={170} view="both" />
      <View style={styles.legend}>
        <Row swatch={colors.accent} label="Works" muscles={worked.primary} />
        {worked.secondary.length > 0 ? <Row swatch="#1C5FA8" label="Also" muscles={worked.secondary} /> : null}
        {kit ? (
          <View style={styles.row}>
            <Ionicons name={kit.icon} size={14} color={colors.textMuted} style={styles.kitIcon} />
            <Text style={styles.text}>
              <Text style={styles.label}>Needs </Text>
              {kit.label}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Row({ swatch, label, muscles }: { swatch: string; label: string; muscles: (keyof typeof MUSCLE_LABELS)[] }) {
  return (
    <View style={styles.row}>
      <View style={[styles.swatch, { backgroundColor: swatch }]} />
      <Text style={styles.text}>
        <Text style={styles.label}>{label} </Text>
        {muscles.map((m) => MUSCLE_LABELS[m]).join(', ')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.md,
    marginHorizontal: spacing.md,
  },
  legend: { flex: 1, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  swatch: { width: 12, height: 12, borderRadius: 3, marginTop: 4 },
  kitIcon: { marginTop: 2, width: 12 },
  text: { flex: 1, color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  label: { color: colors.text, fontWeight: '700' },
});
