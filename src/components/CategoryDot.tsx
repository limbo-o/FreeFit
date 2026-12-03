import { StyleSheet, View } from 'react-native';
import { colorFor, type CategoryKind } from '../db/repo/categories';

type Props = { category?: string; kind?: CategoryKind; color?: string; size?: number };

/** Coloured dot for a category of any catalogue (strength by default), or an explicit colour. */
export function CategoryDot({ category, kind = 'exercise', color, size = 12 }: Props) {
  const fill = color ?? (category ? colorFor(kind, category) : undefined);
  return <View style={[styles.dot, { width: size, height: size, borderRadius: size / 2, backgroundColor: fill }]} />;
}

const styles = StyleSheet.create({ dot: {} });
