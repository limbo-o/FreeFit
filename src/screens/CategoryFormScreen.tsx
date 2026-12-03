import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { IconButton } from '../components/IconButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { CATEGORY_PALETTE, createCategory, hasCategory } from '../db/repo/categories';
import type { RootScreenProps } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

const TITLES = { exercise: 'New Category', stretch: 'New Body Part', hiit: 'New Category' } as const;
const PLACEHOLDERS = { exercise: 'e.g. Forearms', stretch: 'e.g. Wrists', hiit: 'e.g. Pool' } as const;

/** Add a category to one of the catalogues: a name and a colour for its dot. */
export function CategoryFormScreen({ navigation, route }: RootScreenProps<'CategoryForm'>) {
  const { kind } = route.params;
  const [name, setName] = useState('');
  const [color, setColor] = useState(CATEGORY_PALETTE[8]);

  const save = () => {
    if (!name.trim()) return Alert.alert('Name required', 'Give the category a name.');
    if (hasCategory(kind, name)) return Alert.alert('Already exists', `"${name.trim()}" is already a category.`);
    createCategory(kind, name, color);
    navigation.goBack();
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        modal
        left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />}
        title={TITLES[kind]}
        right={
          <Pressable onPress={save} hitSlop={10} accessibilityRole="button">
            <Text style={styles.save}>Save</Text>
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.field}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={PLACEHOLDERS[kind]}
            placeholderTextColor={colors.textMuted}
            autoFocus
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={save}
            style={styles.input}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Colour</Text>
          <View style={styles.palette}>
            {CATEGORY_PALETTE.map((c) => (
              <Pressable key={c} onPress={() => setColor(c)} accessibilityLabel={`colour ${c}`} style={[styles.swatch, { backgroundColor: c }, c === color && styles.swatchActive]} />
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingVertical: spacing.md, gap: spacing.xl, paddingBottom: spacing.xl * 2 },
  save: { color: colors.accent, fontSize: 17, fontWeight: '600' },
  field: { paddingHorizontal: spacing.md, gap: spacing.sm },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase' },
  input: { color: colors.text, fontSize: 20, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, paddingTop: spacing.sm },
  swatch: { width: 40, height: 40, borderRadius: radius.md, borderWidth: 3, borderColor: 'transparent' },
  swatchActive: { borderColor: colors.text },
});
