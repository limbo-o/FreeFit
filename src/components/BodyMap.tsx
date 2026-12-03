import Body, { type Slug } from 'react-native-body-highlighter';
import { StyleSheet, View } from 'react-native';
import { colors } from '../theme';
import type { Muscle, Worked } from '../domain/muscles';

/**
 * A body with the worked muscles lit up.
 *
 * The figure is real traced anatomy from `react-native-body-highlighter` (MIT, © 2022 ELABBASSI
 * Hicham), not something assembled out of ellipses here. An earlier version of this file drew its
 * own figure from primitives and it looked exactly like what it was. A human silhouette needs
 * bezier work, and there is a well-made MIT one built on react-native-svg, which is already a
 * dependency, so there is no reason to do a worse job by hand.
 *
 * What it still cannot do is move: the paths are a fixed anatomical stance, so the exercise's
 * equipment is shown beside the figure rather than held in its hands.
 */

/** Our muscles, in the library's vocabulary. It has one deltoid group, so all three map to it. */
const SLUG: Record<Muscle, Slug> = {
  neck: 'neck',
  traps: 'trapezius',
  chest: 'chest',
  frontDelts: 'deltoids',
  sideDelts: 'deltoids',
  rearDelts: 'deltoids',
  lats: 'upper-back',
  lowerBack: 'lower-back',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'forearm',
  abs: 'abs',
  obliques: 'obliques',
  glutes: 'gluteal',
  quads: 'quadriceps',
  hamstrings: 'hamstring',
  calves: 'calves',
};

/** Which slugs only exist on one side, so a figure is only worth drawing when it has something. */
const BACK_ONLY: Muscle[] = ['lats', 'lowerBack', 'glutes', 'hamstrings'];
const FRONT_ONLY: Muscle[] = ['chest', 'abs', 'obliques', 'biceps', 'quads'];

export type BodyView = 'front' | 'back' | 'both';

/** When there is only room for one figure, the side carrying the primary muscles wins. */
export function dominant(worked: Worked): 'front' | 'back' {
  const back = worked.primary.filter((m) => BACK_ONLY.includes(m)).length;
  const front = worked.primary.filter((m) => FRONT_ONLY.includes(m)).length;
  return back > front ? 'back' : 'front';
}

/** Show only the side that has something to say, unless both do. */
export function viewFor(worked: Worked): BodyView {
  const all = [...worked.primary, ...worked.secondary];
  const back = all.some((m) => BACK_ONLY.includes(m));
  const front = all.some((m) => FRONT_ONLY.includes(m));
  if (back && front) return 'both';
  if (back) return 'back';
  return 'front';
}

type Props = {
  worked: Worked;
  /** Height in points. The library draws at 2:1, so the width is half this. */
  size?: number;
  view?: BodyView;
};

/** Below this height a second figure makes both unreadable, so only the dominant side is drawn. */
const BOTH_NEEDS = 64;

/** The un-worked body. Light enough to read against black, dim enough that a highlight shouts. */
const RESTING = '#4A4A4E';
/** A shade up from the muscle tone, so the head still reads as a head without drawing the eye. */
const SKIN = '#56565B';
const SECONDARY = '#1C5FA8';

export function BodyMap({ worked, size = 44, view }: Props) {
  const wanted = view ?? viewFor(worked);
  const shown: BodyView = wanted === 'both' && size < BOTH_NEEDS ? dominant(worked) : wanted;
  const sides: ('front' | 'back')[] = shown === 'both' ? ['front', 'back'] : [shown];

  // Primary muscles take intensity 1, secondary 2, which the library maps onto `colors` in order.
  // The head and hair ship with their own pale fill, which reads as a bright blob against black,
  // so they are passed explicitly to be toned down with the rest of the body.
  const data = [
    { slug: 'head' as Slug, color: SKIN },
    { slug: 'hair' as Slug, color: SKIN },
    ...worked.primary.map((m) => ({ slug: SLUG[m], intensity: 1 })),
    ...worked.secondary.filter((m) => !worked.primary.includes(m)).map((m) => ({ slug: SLUG[m], intensity: 2 })),
  ];

  return (
    <View style={styles.row}>
      {sides.map((side) => (
        <Body
          key={side}
          data={data}
          side={side}
          gender="male"
          scale={size / 400}
          colors={[colors.accent, SECONDARY]}
          defaultFill={RESTING}
          border="none"
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
