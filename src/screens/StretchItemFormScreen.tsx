import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { DurationStepper } from '../components/DurationStepper';
import { IconButton } from '../components/IconButton';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  getStretchItem,
  getStretchTemplateItem,
  removeStretchItem,
  removeStretchTemplateItem,
  updateStretchItem,
  updateStretchTemplateItem,
} from '../db/repo/stretches';
import { formatDuration } from '../domain/dates';
import type { RootScreenProps } from '../navigation/types';
import { colors, spacing } from '../theme';

const PRESETS = [30, 45, 60, 90, 120, 180];

/** Hold time for one stretch in a routine or a logged day. */
export function StretchItemFormScreen({ navigation, route }: RootScreenProps<'StretchItemForm'>) {
  const { kind, itemId } = route.params;
  const item = kind === 'template' ? getStretchTemplateItem(itemId) : getStretchItem(itemId);
  const [seconds, setSeconds] = useState(item?.seconds ?? 60);
  if (!item) return null;

  const save = () => {
    if (kind === 'template') updateStretchTemplateItem(item.id, seconds);
    else updateStretchItem(item.id, seconds);
    navigation.goBack();
  };

  const remove = () => {
    if (kind === 'template') removeStretchTemplateItem(item.id);
    else removeStretchItem(item.id);
    navigation.goBack();
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        modal
        left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />}
        title={item.name}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.field}>
          <Text style={styles.label}>Hold for</Text>
          <DurationStepper seconds={seconds} onChange={(s) => setSeconds(Math.max(10, s))} step={15} presets={PRESETS} large />
          {item.twoSided ? (
            <Text style={styles.hint}>Left & right: {formatDuration(Math.round(seconds / 2))} per side</Text>
          ) : null}
        </View>
        <PrimaryButton label="Save" icon="checkmark" onPress={save} />
        <PrimaryButton label="Remove from this list" icon="trash-outline" variant="danger" onPress={remove} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingVertical: spacing.xl, gap: spacing.xl, paddingBottom: spacing.xl * 2 },
  field: { paddingHorizontal: spacing.md, gap: spacing.md, alignItems: 'center' },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', alignSelf: 'flex-start' },
  hint: { color: colors.textMuted, fontSize: 15 },
});
