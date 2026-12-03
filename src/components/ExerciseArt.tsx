import Svg, { Path } from 'react-native-svg';
import { StyleSheet, View } from 'react-native';
import { artFor, ART_VIEWBOX } from '../assets/exerciseArt';
import { BodyMap } from './BodyMap';
import { colors } from '../theme';
import type { Worked } from '../domain/muscles';

/**
 * The exercise itself, drawn: a figure mid-rep holding whatever it holds, so a dumbbell curl
 * looks like a dumbbell curl rather than a lit-up bicep.
 *
 * Not every exercise has one. The set covers 73 of our catalogue's movements but almost none of
 * the stretches, and an exercise the user invents has none by definition, so `worked` is taken
 * as well and a body map is shown instead whenever there is no drawing. That keeps every row
 * looking like something.
 */

type Props = {
  name: string;
  /** Drawn instead when there is no artwork for this name. */
  worked: Worked;
  size?: number;
  /** Passed through to the body map fallback. */
  view?: 'front' | 'back' | 'both';
};

export function ExerciseArt({ name, worked, size = 46, view }: Props) {
  const d = artFor(name);
  if (!d) return <BodyMap worked={worked} size={size} view={view} />;
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={ART_VIEWBOX}>
        <Path d={d} fill={colors.text} fillRule="evenodd" />
      </Svg>
    </View>
  );
}

/** True when we have a drawing, so a caller can reserve the right width. */
export const hasArt = (name: string) => artFor(name) !== null;

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
