import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

/**
 * The hint beside a draggable list, which says "drop it" while something is held. Both lines sit
 * in the same box, sized by the usual hint: swapping one for the other changed its height on
 * pick-up and drop, which shifted the whole list under the finger and read as flicker.
 */
export function DragHint({ dragging, hint, drop = 'Drop it where you want it.', style }: { dragging: boolean; hint: string; drop?: string; style?: StyleProp<TextStyle> }) {
  return (
    <View>
      <Text style={[style, dragging && styles.hidden]}>{hint}</Text>
      {dragging ? <Text style={[style, styles.over]}>{drop}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  over: { position: 'absolute', top: 0, left: 0, right: 0 },
});
