import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { ScrollViewContainer } from 'react-native-reorderable-list';
import { DraggableCards } from '../components/DraggableCards';
import { DragHint } from '../components/DragHint';
import { AddRow } from '../components/AddRow';
import { EmptyState } from '../components/EmptyState';
import { HiitRow } from '../components/HiitRow';
import { IconButton } from '../components/IconButton';
import { confirm, showMenu } from '../components/menu';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLiveQuery } from '../db/live';
import { deleteHiitTemplate, getHiitTemplate, getHiitTemplateItems, removeHiitTemplateItem, renameHiitTemplate } from '../db/repo/hiit';
import { blockSeconds } from '../db/repo/hiit';
import { formatDuration } from '../domain/dates';
import { setOrder } from '../db/repo/templates';
import type { RootScreenProps } from '../navigation/types';
import { useDiscardIfEmpty } from '../navigation/useDiscardIfEmpty';
import { colors, radius, spacing } from '../theme';

export function HiitTemplateEditorScreen({ navigation, route }: RootScreenProps<'HiitTemplateEditor'>) {
  const { templateId, isNew } = route.params;
  const { template, items } = useLiveQuery(() => ({ template: getHiitTemplate(templateId), items: getHiitTemplateItems(templateId) }), [templateId]);
  useDiscardIfEmpty(navigation, !!isNew, items.length === 0, () => deleteHiitTemplate(templateId));
  const [dragging, setDragging] = useState(false);
  const [name, setName] = useState(template?.name ?? '');

  const onChangeName = (value: string) => {
    setName(value);
    if (value.trim()) renameHiitTemplate(templateId, value.trim());
  };

  const remove = () =>
    confirm('Delete routine?', 'Days already logged from it are kept.', 'Delete', () => {
      deleteHiitTemplate(templateId);
      navigation.goBack();
    });

  const edit = (itemId: number) => navigation.navigate('HiitBlockForm', { target: { kind: 'template', templateId }, itemId });
  const itemMenu = (id: number, label: string) =>
    showMenu(label, [
      { label: 'Edit block', onPress: () => edit(id) },
      { label: 'Remove', destructive: true, onPress: () => removeHiitTemplateItem(id) },
    ]);

  if (!template) return null;
  const total = items.reduce((acc, b) => acc + blockSeconds(b), 0);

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
          <TextInput value={name} onChangeText={onChangeName} placeholder="e.g. Bike Sprints" placeholderTextColor={colors.textMuted} selectTextOnFocus returnKeyType="done" style={styles.input} />
        </View>

        {items.length === 0 ? (
          <EmptyState icon="fitness-outline" title="No blocks yet" hint="Add interval blocks (work / rest × rounds) or steady blocks." />
        ) : (
          <>
            <DragHint
              dragging={dragging}
              style={styles.hint}
              hint={`${items.length} block${items.length === 1 ? '' : 's'} · ${formatDuration(total)} total. Tap a block to edit it. Hold one to drag it, or hold and let go for its options.`}
            />
            <DraggableCards
              onDragChange={setDragging}
              onReorder={(ids) => setOrder('hiit_template_items', ids)}
              cards={items.map((block) => ({
                ids: [block.id],
                onHold: () => itemMenu(block.id, block.name),
                render: (_dragging, drag) => (
                  <View style={styles.card}>
                    <HiitRow block={block} onPress={() => edit(block.id)} onMenu={() => itemMenu(block.id, block.name)} onLongPress={drag} />
                  </View>
                ),
              }))}
            />
          </>
        )}

        <AddRow label="Add block" onAdd={() => navigation.navigate('HiitExercisePicker', { target: { kind: 'template', templateId } })} />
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
