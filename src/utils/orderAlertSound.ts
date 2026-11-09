import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Vibration } from 'react-native';

const orderAlertSound = require('../../assets/sounds/order-alert.wav');

let player: AudioPlayer | null = null;
let audioModeReady = false;

export type OrderAlertPlaybackOptions = {
  sound?: boolean;
  vibration?: boolean;
};

async function ensureAudioMode() {
  if (audioModeReady) return;
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: false,
    interruptionMode: 'mixWithOthers',
  });
  audioModeReady = true;
}

function releasePlayer() {
  if (!player) return;
  try {
    player.pause();
  } catch {
    // ignore
  }
  try {
    player.remove();
  } catch {
    // ignore
  }
  player = null;
}

/** Plays the local incoming-order chime. Falls back to vibration only on failure. */
export async function playIncomingOrderAlert(
  options: OrderAlertPlaybackOptions = {},
): Promise<void> {
  const playSound = options.sound !== false;
  const playVibration = options.vibration !== false;

  if (playVibration) {
    try {
      // One short vibration per newly presented order — never a repeating pattern.
      Vibration.vibrate(180);
    } catch {
      // Vibration may be unavailable on some devices/emulators.
    }
  }

  if (!playSound) return;

  try {
    await ensureAudioMode();

    if (player) {
      try {
        await player.seekTo(0);
        player.play();
        return;
      } catch {
        releasePlayer();
      }
    }

    const next = createAudioPlayer(orderAlertSound, { updateInterval: 500 });
    next.volume = 1;
    next.loop = false;
    player = next;
    next.play();
  } catch {
    releasePlayer();
    // Sound is best-effort — popup still shows without audio.
  }
}

export async function stopIncomingOrderAlert(): Promise<void> {
  releasePlayer();
}
