import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { Sport } from '../domain/run';
import { colors } from '../theme';

/** A run loops through town; a ride sweeps across it and off the edge, somewhere further. */
const ROUTES: Record<Sport, { d: string; start: [number, number]; end: [number, number] | null }> = {
  run: {
    d: 'M48 112 C 60 84, 92 70, 126 74 C 160 78, 170 46, 204 40 C 240 34, 262 56, 252 78 C 244 96, 280 104, 312 92',
    start: [48, 112],
    end: [312, 92],
  },
  ride: {
    d: 'M22 126 C 70 120, 84 92, 128 90 C 176 88, 186 112, 236 102 C 286 92, 300 46, 372 38',
    start: [22, 126],
    end: null,
  },
};

/**
 * A night-mode map with a run (or ride) traced across it: streets, a park, a river and a glowing
 * route from a green start. Drawn rather than photographed, so it is ours and costs nothing to
 * ship.
 */
export function RunArt({ sport = 'run' }: { sport?: Sport }) {
  const route = ROUTES[sport];
  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 150" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#0C1726" />
          <Stop offset="1" stopColor="#111319" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="360" height="150" fill="url(#sky)" />
      {/* A park and a river under the streets. */}
      <Path d="M210 18 C 250 8, 300 22, 318 52 C 330 74, 296 92, 262 86 C 230 80, 196 60, 210 18 Z" fill="#11281C" />
      <Path d="M-10 120 C 40 104, 90 132, 150 118 C 210 104, 250 128, 370 110" stroke="#0E2742" strokeWidth={14} fill="none" />
      {/* Streets. */}
      {[
        'M0 40 L360 28',
        'M0 78 L360 70',
        'M30 0 L60 150',
        'M120 0 L138 150',
        'M200 0 L214 150',
        'M290 0 L300 150',
        'M0 140 L360 132',
      ].map((d) => (
        <Path key={d} d={d} stroke="#1C2534" strokeWidth={3} />
      ))}
      {/* The route: a soft glow under a sharp line. */}
      <Path
        d={route.d}
        stroke={colors.accent}
        strokeOpacity={0.3}
        strokeWidth={12}
        fill="none"
        strokeLinecap="round"
      />
      <Path
        d={route.d}
        stroke={colors.accent}
        strokeWidth={4}
        fill="none"
        strokeLinecap="round"
      />
      <Circle cx={route.start[0]} cy={route.start[1]} r="6" fill={colors.green} stroke="#0C1726" strokeWidth={2} />
      {route.end ? <Circle cx={route.end[0]} cy={route.end[1]} r="7" fill={colors.text} stroke={colors.accent} strokeWidth={3} /> : null}
    </Svg>
  );
}
