import Constants from 'expo-constants';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import type { RunPoint } from '../domain/run';
import { colors } from '../theme';

/**
 * Whether real map tiles can be shown. iOS uses Apple Maps, which needs nothing; Android uses
 * Google Maps, which crashes the app outright without an API key (`android.config.googleMaps.
 * apiKey` in app.json). Without one, screens draw the route with `RouteSketch` instead.
 */
export const HAS_MAP_TILES =
  Platform.OS !== 'android' || !!(Constants.expoConfig?.android as { config?: { googleMaps?: { apiKey?: string } } } | undefined)?.config?.googleMaps?.apiKey;

const PAD = 24;

/**
 * A route drawn on its own: each stretch of running as a line (a pause leaves a gap), a green
 * start and the latest point, scaled to fit, north up. Used where map tiles aren't available.
 */
export function RouteSketch({ points, live, style }: { points: RunPoint[]; live?: boolean; style?: StyleProp<ViewStyle> }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const drawable = points.length > 1 && size.w > 0;

  let lines: string[] = [];
  let start: [number, number] | null = null;
  let end: [number, number] | null = null;
  if (drawable) {
    // Equirectangular is plenty at running scale: shrink longitude by the latitude's cosine.
    const k = Math.cos((points[0].lat * Math.PI) / 180);
    const xs = points.map((p) => p.lon * k);
    const ys = points.map((p) => -p.lat);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const spanX = Math.max(...xs) - minX || 1e-9;
    const spanY = Math.max(...ys) - minY || 1e-9;
    const scale = Math.min((size.w - PAD * 2) / spanX, (size.h - PAD * 2) / spanY);
    const offX = (size.w - spanX * scale) / 2;
    const offY = (size.h - spanY * scale) / 2;
    const at = (i: number): [number, number] => [offX + (xs[i] - minX) * scale, offY + (ys[i] - minY) * scale];
    const segs: string[][] = [];
    points.forEach((p, i) => {
      if (i === 0 || points[i - 1].seg !== p.seg) segs.push([]);
      segs[segs.length - 1].push(at(i).join(','));
    });
    lines = segs.filter((s) => s.length > 1).map((s) => s.join(' '));
    start = at(0);
    end = at(points.length - 1);
  }

  return (
    <View style={[styles.wrap, style]} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 ? (
        <Svg width={size.w} height={size.h}>
          {/* A faint grid, so the line has something to sit on. */}
          {Array.from({ length: Math.ceil(size.w / 48) }, (_, i) => (
            <Line key={`v${i}`} x1={i * 48} y1={0} x2={i * 48} y2={size.h} stroke={colors.border} strokeWidth={StyleSheet.hairlineWidth} />
          ))}
          {Array.from({ length: Math.ceil(size.h / 48) }, (_, i) => (
            <Line key={`h${i}`} x1={0} y1={i * 48} x2={size.w} y2={i * 48} stroke={colors.border} strokeWidth={StyleSheet.hairlineWidth} />
          ))}
          {lines.map((pts, i) => (
            <Polyline key={i} points={pts} fill="none" stroke={colors.accent} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {start ? <Circle cx={start[0]} cy={start[1]} r={6} fill={colors.green} stroke={colors.bg} strokeWidth={2} /> : null}
          {end ? <Circle cx={end[0]} cy={end[1]} r={7} fill={colors.text} stroke={colors.accent} strokeWidth={3} /> : null}
        </Svg>
      ) : null}
      {!drawable && size.w > 0 ? (
        <View style={styles.empty} pointerEvents="none">
          <Text style={styles.emptyText}>{live ? 'Your route draws here as you go.' : 'No route recorded.'}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#0E1118', overflow: 'hidden' },
  empty: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: colors.textMuted, fontSize: 15 },
});
