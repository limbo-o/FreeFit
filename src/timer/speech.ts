import * as Speech from 'expo-speech';
import { getVoiceOn } from '../db/repo/settings';

/**
 * Spoken announcements for the hands-free modes ("Next: Butterfly Pose", "three, two, one").
 * Everything goes through here so one setting can silence the lot, and so a new line always
 * replaces the one still being read rather than queueing behind it.
 */
export function say(text: string | undefined | null, onDone?: () => void) {
  // With the voice off (or nothing to read) the caller still needs to carry on straight away.
  if (!text || !getVoiceOn()) {
    onDone?.();
    return;
  }
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    clearTimeout(safety);
    onDone?.();
  };
  // Hands-free modes hang off this callback, so never let a missing one stall the routine.
  const safety = setTimeout(done, Math.max(4000, text.length * 120));
  try {
    Speech.stop();
    Speech.speak(text, { rate: 1.0, pitch: 1.0, onDone: done, onStopped: done, onError: done });
  } catch {
    done();
  }
}

export function stopSpeaking() {
  try {
    Speech.stop();
  } catch {}
}
