import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '../theme';

/** One leg of a filmed stretch: into it, a hold that loops, back out. All start and end in the home pose. */
type Clips = { in: number; hold: number; out: number };
type Side = 'left' | 'right';

/**
 * The filmed stretches, by catalogue name (the trial set, bundled with the app). A one-sided
 * stretch has `both`; a two-sided one a leg per side.
 */
const VIDEOS: Record<string, { both?: Clips; left?: Clips; right?: Clips }> = {
  'Butterfly Pose': {
    both: {
      in: require('../../assets/stretch-videos/butterfly-in.mp4'),
      hold: require('../../assets/stretch-videos/butterfly-hold.mp4'),
      out: require('../../assets/stretch-videos/butterfly-out.mp4'),
    },
  },
  'Seated Spinal Twist': {
    left: {
      in: require('../../assets/stretch-videos/twist-left-in.mp4'),
      hold: require('../../assets/stretch-videos/twist-left-hold.mp4'),
      out: require('../../assets/stretch-videos/twist-left-out.mp4'),
    },
    right: {
      in: require('../../assets/stretch-videos/twist-right-in.mp4'),
      hold: require('../../assets/stretch-videos/twist-right-hold.mp4'),
      out: require('../../assets/stretch-videos/twist-right-out.mp4'),
    },
  },
  'Standing Quad Stretch': {
    left: {
      in: require('../../assets/stretch-videos/quad-left-in.mp4'),
      hold: require('../../assets/stretch-videos/quad-left-hold.mp4'),
      out: require('../../assets/stretch-videos/quad-left-out.mp4'),
    },
    right: {
      in: require('../../assets/stretch-videos/quad-right-in.mp4'),
      hold: require('../../assets/stretch-videos/quad-right-hold.mp4'),
      out: require('../../assets/stretch-videos/quad-right-out.mp4'),
    },
  },
};

export function clipsFor(name: string, side: Side | null): Clips | null {
  const v = VIDEOS[name];
  if (!v) return null;
  return (side ? v[side] : v.both) ?? v.both ?? null;
}

/**
 * Where a leg is: `ready` while it is announced (still on its first frame, the home pose), `in`
 * from the count-in (the way in, then the hold looping until told otherwise), `out` once the hold
 * is over.
 */
export type VideoStep = 'ready' | 'in' | 'out';

/** Muted, and mixing with other audio, so the voice and the bell carry on over it. */
const quiet = (p: VideoPlayer) => {
  p.muted = true;
  p.audioMixingMode = 'mixWithOthers';
};

/**
 * Plays one leg of a stretch. Each clip has its own player and view, stacked, so moving from one
 * to the next shows no black frame while a new source loads.
 */
export function StretchVideo({ clips, step }: { clips: Clips; step: VideoStep }) {
  const inP = useVideoPlayer(clips.in, quiet);
  const holdP = useVideoPlayer(clips.hold, (p) => {
    quiet(p);
    p.loop = true;
  });
  const outP = useVideoPlayer(clips.out, quiet);
  const [shown, setShown] = useState<'in' | 'hold' | 'out'>('in');
  const stepRef = useRef(step);
  stepRef.current = step;

  useEffect(() => {
    if (step === 'ready') {
      inP.pause();
      inP.currentTime = 0;
      setShown('in');
    } else if (step === 'in') {
      inP.currentTime = 0;
      inP.play();
      setShown('in');
    } else {
      holdP.pause();
      outP.currentTime = 0;
      outP.play();
      setShown('out');
    }
  }, [step, inP, holdP, outP]);

  // The way in runs straight on into the hold, which loops until the hold is over.
  useEffect(() => {
    const sub = inP.addListener('playToEnd', () => {
      if (stepRef.current !== 'in') return;
      holdP.currentTime = 0;
      holdP.play();
      setShown('hold');
    });
    return () => sub.remove();
  }, [inP, holdP]);

  const view = (player: VideoPlayer, which: typeof shown) => (
    <VideoView player={player} style={[StyleSheet.absoluteFill, { opacity: shown === which ? 1 : 0 }]} contentFit="cover" nativeControls={false} />
  );
  return (
    <View style={styles.frame}>
      {view(inP, 'in')}
      {view(holdP, 'hold')}
      {view(outP, 'out')}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { marginHorizontal: spacing.md, aspectRatio: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.card },
});
