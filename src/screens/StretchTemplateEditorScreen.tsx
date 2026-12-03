import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { ScrollViewContainer } from 'react-native-reorderable-list';
import { DraggableCards } from '../components/DraggableCards';
import { DragHint } from '../components/DragHint';
import { EmptyState } from '../components/EmptyState';
import { IconButton } from '../components/IconButton';
import { confirm, showMenu } from '../components/menu';
import { AddRow } from '../components/AddRow';
import { ScreenHeader } from '../components/ScreenHeader';
import { StretchRow } from '../components/StretchRow';
import { useLiveQuery } from '../db/live';
import {
  deleteStretchTemplate,
  getStretchTemplate,
  getStretchTemplateItems,
  removeStretchTemplateItem,
  renameStretchTemplate,
} from '../db/repo/stretches';
import { colorFor } from '../db/repo/categories';
import { setOrder } from '../db/repo/templates';
import type { RootScreenProps } from '../navigation/types';
import { useDiscardIfEmpty } from '../navigation/useDiscardIfEmpty';
import { colors, radius, spacing } from '../theme';

export function StretchTemplateEditorScreen({ navigation, route }: RootScreenProps<'StretchTemplateEditor'>) {
  const { templateId, isNew } = route.params;
  const { template, items } = useLiveQuery(
    () => ({ template: getStretchTemplate(templateId), items: getStretchTemplateItems(templateId) }),
    [templateId],
  );
  useDiscardIfEmpty(navigation, !!isNew, items.length === 0, () => deleteStretchTemplate(templateId));
  const [dragging, setDragging] = useState(false);
  const [name, setName] = useState(template?.name ?? '');

  const onChangeName = (value: string) => {
    setName(value);
    if (value.trim()) renameStretchTemplate(templateId, value.trim());
  };

  const remove = () =>
    confirm('Delete routine?', 'Days already logged from it are kept.', 'Delete', () => {
      deleteStretchTemplate(templateId);
      navigation.goBack();
    });

  const edit = (itemId: number) => navigation.navigate('StretchItemForm', { kind: 'template', itemId });

  const itemMenu = (id: number, label: string) =>
    showMenu(label, [
      { label: 'Change hold time', onPress: () => edit(id) },
      { label: 'Remove', destructive: true, onPress: () => removeStretchTemplateItem(id) },
    ]);

  if (!template) return null;

  return (
    <View style={styles.screen}>
      <ScreenHeader
        left={<IconButton name="chevron-back" size={28} onPress={() => navigation.goBack()} accessibilityLabel="back" />}
        title={name || 'Routine'}
        right={
          <IconButton
            name="ellipsis-horizontal-circle-outline"
            onPress={() => showMenu(template.name, [{ label: 'Delete routine', destructive: true, onPress: remove }])}
            accessibilityLabel="routine options"
          />
        }
      />
      <ScrollViewContainer contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.field}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            value={name}
            onChangeText={onChangeName}
            placeholder="e.g. Day 1"
            placeholderTextColor={colors.textMuted}
            selectTextOnFocus
            returnKeyType="done"
            style={styles.input}
          />
        </View>

        {items.length === 0 ? (
          <EmptyState icon="body-outline" title="No stretches yet" hint="Add each pose with how long to hold it." />
        ) : (
          <>
            <DragHint dragging={dragging} style={styles.hint} hint="Tap a stretch to change its hold time. Hold one to drag it, or hold and let go for its options." />
            <DraggableCards
              onDragChange={setDragging}
              onReorder={(ids) => setOrder('stretch_template_items', ids)}
              cards={items.map((item) => ({
                ids: [item.id],
                onHold: () => itemMenu(item.id, item.name),
                render: (_dragging, drag) => (
                  <View style={styles.card}>
                    <StretchRow
                      onLongPress={drag}
                      name={item.name}
                      color={colorFor('stretch', item.area)}
                      area={item.area}
                      seconds={item.seconds}
                      reps={item.reps}
                      twoSided={item.twoSided}
                      onPress={() => edit(item.id)}
                      onMenu={() => itemMenu(item.id, item.name)}
                    />
                  </View>
                ),
              }))}
            />
          </>
        )}

        <AddRow label="Add stretch" onAdd={() => navigation.navigate('StretchPicker', { target: { kind: 'template', templateId } })} />
      </ScrollViewContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingVertical: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  field: { paddingHorizontal: spacing.md, gap: spacing.xs },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase' },
  hint: { color: colors.textMuted, fontSize: 13, paddingHorizontal: spacing.md },
  input: { color: colors.text, fontSize: 20, fontWeight: '600', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  card: { backgroundColor: colors.card, borderRadius: radius.md, marginHorizontal: spacing.md, overflow: 'hidden' },
});
