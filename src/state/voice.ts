import { setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

/**
 * Voice cues that keep talking with the phone locked or on silent.
 * Speech plays over music without pausing or lowering it.
 */
let ready: Promise<void> | null = null;

function prepare() {
  if (Platform.OS === 'web') return Promise.resolve();
  ready ??= setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  return ready;
}

export function say(text: string, rate = 1.02) {
  prepare().then(() => {
    Speech.stop();
    Speech.speak(text, { rate, useApplicationAudioSession: true });
  });
}

export function hush() {
  Speech.stop();
}