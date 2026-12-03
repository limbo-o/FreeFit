import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { getRestSeconds } from '../db/repo/settings';
import { formatDuration } from '../domain/dates';
import { colors, radius } from '../theme';
import { tipDone } from '../state/tips';
import { startTimer, stopTimer, useTimer } from '../timer/store';
import { TipTarget } from './TipTarget';

/** Header rest timer: tap to start/stop, long-press to change the default length. */
export function TimerButton() {
  const navigation = useNavigation();
  const timer = useTimer();

  const onPress = () => {
    tipDone('timer');
    if (timer.running) stopTimer();
    else startTimer(getRestSeconds());
  };

  return (
    <TipTarget id="timer">
      <Pressable
        onPress={onPress}
        onLongPress={() => {
          tipDone('timer');
          navigation.navigate('TimerSettings');
        }}
        delayLongPress={350}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={timer.running ? 'stop timer' : 'start rest timer'}
        style={({ pressed }) => [styles.btn, timer.running && styles.running, pressed && styles.pressed]}
      >
        {timer.running ? (
          <Text style={styles.time}>{formatDuration(timer.remaining)}</Text>
        ) : (
          <Ionicons name="timer-outline" size={26} color={colors.text} />
        )}
      </Pressable>
    </TipTarget>
  );
}

const styles = StyleSheet.create({
  btn: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  running: { backgroundColor: colors.accent },
  pressed: { opacity: 0.6 },
  time: { color: colors.text, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
