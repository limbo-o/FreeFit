import { ReactNode, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import {
  NestedReorderableList,
  reorderItems,
  useIsActive,
  useReorderableDrag,
  type ReorderableListDragEndEvent,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';
import { scheduleOnRN } from 'react-native-worklets';

export type DraggableCard = {
  /** Rows this card stands for: one exercise, or every member of a superset. */
  ids: number[];
  /**
   * `drag` lifts the card: a row inside it that is itself pressable (a set, a block, a template
   * row) passes it as its own `onLongPress`, since the card can't see a long press on its rows.
   */
  render: (dragging: boolean, drag: () => void) => ReactNode;
  /** Hold the card and let go without moving it (a row's menu, say). */
  onHold?: () => void;
};

type Props = {
  cards: DraggableCard[];
  onReorder: (ids: number[]) => void;
  /** Called while a card is held, so the screen can change its hint. */
  onDragChange?: (dragging: boolean) => void;
};

/** How long a hold lifts a card. Rows that start the drag themselves use the same. */
export const DRAG_HOLD_MS = 250;

/**
 * One card. A long press anywhere it has no pressable row of its own lifts it; its rows lift it
 * through `drag`. It has to be a plain long press: a gesture-handler one takes the touch from
 * the list's own drag tracking, and the card lifts but never follows the finger.
 */
function Cell({ card }: { card: DraggableCard }) {
  const drag = useReorderableDrag();
  const active = useIsActive();
  return (
    <Pressable onLongPress={drag} delayLongPress={DRAG_HOLD_MS} style={styles.card}>
      {card.render(active, drag)}
    </Pressable>
  );
}

/**
 * Reorder the cards in place: hold one and it lifts, the others move aside, and dropping it saves
 * the new order. Built on react-native-reorderable-list, which runs the drag on the UI thread
 * (smooth however heavy the cards are) and scrolls the screen when a card nears the edge. The
 * screen's scroll view must be its `ScrollViewContainer`.
 */
export function DraggableCards({ cards, onReorder, onDragChange }: Props) {
  /**
   * The new order, shown until the parent hands over cards in that order, so the drop never
   * flashes the old one. Keyed to the `cards` it came from, so fresh cards replace it.
   */
  const [pending, setPending] = useState<{ from: DraggableCard[]; order: DraggableCard[] } | null>(null);
  const data = pending && pending.from === cards ? pending.order : cards;
  const dataRef = useRef(data);
  dataRef.current = data;
  /** Whether the held card passed any other: if not, letting go is a hold (its menu). */
  const moved = useRef(false);

  const started = () => {
    moved.current = false;
    onDragChange?.(true);
  };
  const shifted = () => {
    moved.current = true;
  };
  const ended = (from: number) => {
    onDragChange?.(false);
    if (!moved.current) dataRef.current[from]?.onHold?.();
  };
  const reorder = ({ from, to }: ReorderableListReorderEvent) => {
    const next = reorderItems(dataRef.current, from, to);
    setPending({ from: cards, order: next });
    onReorder(next.flatMap((c) => c.ids));
  };

  return (
    <NestedReorderableList
      data={data}
      keyExtractor={(c) => String(c.ids[0])}
      renderItem={({ item }) => <Cell card={item} />}
      onReorder={reorder}
      onDragStart={() => {
        'worklet';
        scheduleOnRN(started);
      }}
      onIndexChange={() => {
        'worklet';
        scheduleOnRN(shifted);
      }}
      onDragEnd={({ from }: ReorderableListDragEndEvent) => {
        'worklet';
        scheduleOnRN(ended, from);
      }}
      shouldUpdateActiveItem
      scrollEnabled={false}
    />
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 12 },
});
