import { StyleSheet, View } from 'react-native';
import { PrimaryButton } from './PrimaryButton';

type Props = {
  label: string;
  onAdd: () => void;
};

/** "+ Add …" button at the bottom of a day or template. */
export function AddRow({ label, onAdd }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.grow}>
        <PrimaryButton label={label} icon="add" variant="secondary" onPress={onAdd} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  grow: { flex: 1 },
});
