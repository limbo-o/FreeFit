import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { colors } from '../../theme';

/**
 * The welcome screen's background: a handful of photographs that cross-fade into one another,
 * each drifting slowly so a still image still feels alive.
 *
 * The research on static-vs-video welcome screens is thin and almost all of it is vendor
 * marketing; the one point everything agrees on is that a slow-loading hero costs you more than
 * any motion gains you. Bundled stills cost no network at all, so this is the cheap half of the
 * trade: the drift reads as premium, and the screen is up the instant the app is.
 *
 * Every photograph is mounted at once and the whole sequence is driven by ONE looping value.
 * An earlier version swapped a two-layer stack and advanced an index in state, which flickered:
 * for a single frame after the swap the top layer still held the previous target at full opacity.
 * With nothing re-rendering there is nothing left to tear.
 */

type Props = { sources: ImageSourcePropType[] };

/** Seconds of screen time per photograph, and the share of that spent holding still. */
const SEGMENT_MS = 7000;
const HOLD = 0.74;
/** How far the sequence creeps in and back out again. */
const ZOOM = 1.1;

export function HeroSlideshow({ sources }: Props) {
  const [still, setStill] = useState(false);
  const pos = useRef(new Animated.Value(0)).current;
  const count = sources.length;

  // Someone who has asked the system for less motion gets a single, static photograph.
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => alive && setStill(on))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (still || count < 2) return;
    pos.setValue(0);
    const loop = Animated.loop(
      Animated.timing(pos, { toValue: count, duration: count * SEGMENT_MS, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [still, count, pos]);

  /**
   * Photograph `i` holds at full opacity across its own segment and cross-fades at both ends.
   * The first one carries an extra pair of stops at the far end so that it is already back at
   * full opacity when the loop snaps the value to zero, which is what makes the wrap invisible.
   */
  const opacityFor = (i: number) =>
    i === 0
      ? pos.interpolate({
          inputRange: [0, HOLD, 1, count - 1 + HOLD, count],
          outputRange: [1, 1, 0, 0, 1],
          extrapolate: 'clamp',
        })
      : pos.interpolate({
          inputRange: [i - 1 + HOLD, i, i + HOLD, i + 1],
          outputRange: [0, 1, 1, 0],
          extrapolate: 'clamp',
        });

  // One shared drift: each photograph zooms in over its segment and the next one zooms back out,
  // which keeps the motion going and lands on exactly where it started when the loop repeats.
  const scale = pos.interpolate({
    inputRange: Array.from({ length: count + 1 }, (_, i) => i),
    outputRange: Array.from({ length: count + 1 }, (_, i) => (i % 2 === 0 ? 1 : ZOOM)),
    extrapolate: 'clamp',
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {sources.map((source, i) => (
        <Animated.Image
          key={i}
          source={source}
          style={[styles.photo, still ? { opacity: i === 0 ? 1 : 0 } : { opacity: opacityFor(i), transform: [{ scale }] }]}
          resizeMode="cover"
        />
      ))}
      {/* Two scrims: a light one under the status bar, and a deep one the headline sits on. Both
          have to fade to fully transparent, since stopping at a low alpha leaves a visible seam. */}
      <LinearGradient colors={['rgba(0,0,0,0.7)', 'rgba(0,0,0,0)']} style={styles.top} pointerEvents="none" />
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.88)', 'rgba(0,0,0,0.98)', colors.bg]}
        locations={[0, 0.3, 0.56, 0.8, 1]}
        style={styles.bottom}
        pointerEvents="none"
      />
    </View>
  );
}

/** Preloading keeps the first hand-over from stuttering while a file is still being decoded. */
export function preloadHeroes(sources: ImageSourcePropType[]) {
  for (const s of sources) {
    const uri = Image.resolveAssetSource(s)?.uri;
    if (uri) Image.prefetch(uri).catch(() => {});
  }
}

const styles = StyleSheet.create({
  photo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, height: 200 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '78%' },
});
