import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import MapView, { Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ascent, formatClock, formatKm, rateFromPace, rateOf, recentPace, SPORTS, type RunPoint } from '../domain/run';
import { HAS_MAP_TILES, RouteSketch } from '../components/RouteSketch';
import type { RootScreenProps } from '../navigation/types';
import { activeMsAt, discardRun, finishRun, MIN_RUN_M, pauseRun, resumeRun, startRun, useRun } from '../run/tracker';
import { tipDone } from '../state/tips';
import { colors, spacing } from '../theme';
import { say } from '../timer/speech';

/** Fixes better than this many metres are good enough to start on. */
const GOOD_GPS_M = 20;

/** The route drawn as one line per stretch of running, so a pause leaves a gap rather than a jump. */
export function segmentsOf(points: RunPoint[]) {
  const out: { latitude: number; longitude: number }[][] = [];
  points.forEach((p, i) => {
    if (i === 0 || points[i - 1].seg !== p.seg) out.push([]);
    out[out.length - 1].push({ latitude: p.lat, longitude: p.lon });
  });
  return out;
}

/**
 * Recording a run or a ride, the way a running app should: the route drawing itself on a map,
 * the distance big enough to read mid-stride, and three buttons. Closing the screen keeps it
 * going; it can be reopened from the Cardio tab.
 */
export function RunScreen({ navigation, route }: RootScreenProps<'Run'>) {
  const run = useRun();
  // Once recording, the sport is whatever was started; before that, whatever the card chose.
  const sport = run.status === 'idle' ? (route.params?.sport ?? 'run') : run.sport;
  const s = SPORTS[sport];
  const insets = useSafeAreaInsets();
  const map = useRef<MapView>(null);
  const [now, setNow] = useState(Date.now());
  const [countdown, setCountdown] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  /** Centre on a position at street level, unless they have panned away to look around. */
  const centre = (latitude: number, longitude: number, duration = 400) => {
    if (!follow) return;
    map.current?.animateToRegion({ latitude, longitude, latitudeDelta: 0.006, longitudeDelta: 0.006 }, duration);
  };

  // Find them as soon as the screen opens, so the map is on the right street and the GPS has
  // warmed up by the time they press Start. The run itself is recorded by the tracker.
  useEffect(() => {
    let watch: Location.LocationSubscription | null = null;
    let alive = true;
    void (async () => {
      const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
      if (!alive || !perm?.granted) return;
      const known = await Location.getLastKnownPositionAsync().catch(() => null);
      if (alive && known) centre(known.coords.latitude, known.coords.longitude, 0);
      watch = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 2 }, (loc) => {
        setAccuracy(loc.coords.accuracy ?? null);
        centre(loc.coords.latitude, loc.coords.longitude);
      }).catch(() => null);
      if (!alive) watch?.remove();
    })();
    return () => {
      alive = false;
      watch?.remove();
    };
    // Set up once; `centre` reads the latest `follow` through state on each call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow]);

  const activeMs = activeMsAt(run, now);
  const segments = useMemo(() => segmentsOf(run.points), [run.points]);
  const climb = useMemo(() => ascent(run.points), [run.points]);
  const average = rateOf(sport, run.distanceM, activeMs);
  const current = rateFromPace(sport, run.status === 'running' ? recentPace(run.points) : 0);
  const gps = run.accuracy ?? accuracy;

  const begin = async () => {
    tipDone('runStart');
    // Three, two, one: time to put the phone away before the clock starts.
    for (const n of [3, 2, 1]) {
      setCountdown(n);
      say(String(n));
      await new Promise((r) => setTimeout(r, 1000));
    }
    setCountdown(null);
    const result = await startRun(sport);
    if (result === 'denied') {
      Alert.alert('Location is off for FreeFit', 'Allow location while using the app to record runs and rides. It never leaves your phone.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => void Linking.openSettings() },
      ]);
    } else if (result === 'error') {
      Alert.alert(`Couldn't start the ${s.noun}`, 'Location updates could not be started. Try again in a moment.');
    }
  };

  const finish = () => {
    pauseRun();
    const short = run.distanceM < MIN_RUN_M;
    Alert.alert(
      short ? 'Finish without saving?' : `Finish your ${s.noun}?`,
      short ? `Under ${MIN_RUN_M} m is too short to keep.` : `${formatKm(run.distanceM)} km in ${formatClock(activeMsAt(run))}.`,
      [
        { text: 'Keep going', style: 'cancel', onPress: resumeRun },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            discardRun();
            navigation.goBack();
          },
        },
        ...(short
          ? []
          : [
              {
                text: 'Save',
                onPress: () => {
                  const id = finishRun();
                  if (id !== null) navigation.replace('RunSummary', { runId: id });
                  else navigation.goBack();
                },
              },
            ]),
      ],
    );
  };

  const gpsLabel = gps == null ? 'Finding you…' : gps <= GOOD_GPS_M ? 'GPS ready' : `GPS ±${Math.round(gps)} m`;
  const gpsColor = gps != null && gps <= GOOD_GPS_M ? colors.green : colors.orange;

  return (
    <View style={styles.screen}>
      {HAS_MAP_TILES ? (
        <MapView
          ref={map}
          style={styles.map}
          userInterfaceStyle="dark"
          showsUserLocation
          showsMyLocationButton={false}
          showsCompass={false}
          pitchEnabled={false}
          onPanDrag={() => setFollow(false)}
        >
          {segments.map((coords, i) =>
            coords.length > 1 ? <Polyline key={i} coordinates={coords} strokeColor={colors.accent} strokeWidth={6} lineCap="round" lineJoin="round" /> : null,
          )}
        </MapView>
      ) : (
        <RouteSketch points={run.points} live style={styles.map} />
      )}

      <View style={[styles.topBar, { top: insets.top + spacing.sm }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={10}
          accessibilityLabel={run.status === 'idle' ? 'close' : `minimise, the ${s.noun} keeps recording`}
          style={styles.roundButton}
        >
          <Ionicons name={run.status === 'idle' ? 'close' : 'chevron-down'} size={24} color={colors.text} />
        </Pressable>
        <View style={styles.gps}>
          <View style={[styles.gpsDot, { backgroundColor: gpsColor }]} />
          <Text style={styles.gpsText}>{run.status === 'paused' ? 'Paused' : gpsLabel}</Text>
        </View>
        {!follow && HAS_MAP_TILES ? (
          <Pressable onPress={() => setFollow(true)} hitSlop={10} accessibilityLabel="follow my location" style={styles.roundButton}>
            <Ionicons name="navigate" size={20} color={colors.accent} />
          </Pressable>
        ) : (
          <View style={styles.roundSpacer} />
        )}
      </View>

      <View style={[styles.panel, { paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.distanceRow}>
          <Text style={styles.distance}>{formatKm(run.distanceM)}</Text>
          <Text style={styles.distanceUnit}>km</Text>
        </View>
        <View style={styles.stats}>
          <Stat label="Time" value={formatClock(activeMs)} />
          <Stat label={sport === 'ride' ? 'Avg speed' : 'Avg pace'} value={average.value} unit={average.unit} />
          <Stat label={sport === 'ride' ? 'Speed now' : 'Pace now'} value={current.value} unit={current.unit} />
          <Stat label="Climb" value={String(climb)} unit="m" />
        </View>

        <View style={styles.controls}>
          {run.status === 'idle' ? (
            <BigButton label="Start" icon="play" color={colors.accent} onPress={() => void begin()} disabled={countdown !== null} />
          ) : run.status === 'running' ? (
            <BigButton label="Pause" icon="pause" color={colors.cardHeader} onPress={pauseRun} />
          ) : (
            <>
              <BigButton label="Resume" icon="play" color={colors.accent} onPress={resumeRun} />
              <BigButton label="Finish" icon="stop" color={colors.red} onPress={finish} />
            </>
          )}
        </View>
      </View>

      {countdown !== null ? (
        <View style={styles.countdown} pointerEvents="none">
          <Text style={styles.countdownText}>{countdown}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
        {unit ? <Text style={styles.statUnit}> {unit}</Text> : null}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function BigButton({ label, icon, color, onPress, disabled }: { label: string; icon: keyof typeof Ionicons.glyphMap; color: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.bigButton, { backgroundColor: color }, (pressed || disabled) && styles.pressed]}
    >
      <Ionicons name={icon} size={30} color={colors.text} />
      <Text style={styles.bigButtonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  map: { flex: 1 },
  topBar: { position: 'absolute', left: spacing.md, right: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roundButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' },
  roundSpacer: { width: 44 },
  gps: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.7)' },
  gpsDot: { width: 8, height: 8, borderRadius: 4 },
  gpsText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  panel: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -24,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  distanceRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: spacing.sm },
  distance: { color: colors.text, fontSize: 76, fontWeight: '800', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  distanceUnit: { color: colors.textMuted, fontSize: 22, fontWeight: '700' },
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { color: colors.text, fontSize: 21, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statUnit: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  statLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl, paddingTop: spacing.sm },
  bigButton: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', gap: 2 },
  bigButtonText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  countdown: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  countdownText: { color: colors.text, fontSize: 160, fontWeight: '800' },
});
