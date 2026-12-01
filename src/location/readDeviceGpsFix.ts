/**
 * Shared foreground GPS reader. Never fabricates coordinates.
 */

import { Platform } from 'react-native';
import * as Location from 'expo-location';

import {
  gpsFailureMessage,
  isValidGpsFix,
  type GpsFix,
  type GpsReadFailureReason,
} from '@/location/locationHeartbeatLogic';

export type GpsReadResult =
  | { ok: true; fix: GpsFix }
  | { ok: false; reason: GpsReadFailureReason; message: string };

export { gpsFailureMessage };
export type { GpsReadFailureReason };

/** Request foreground permission and read one real device fix. */
export async function readDeviceGpsFix(): Promise<GpsReadResult> {
  if (Platform.OS === 'web') {
    return { ok: false, reason: 'web', message: gpsFailureMessage('web') };
  }

  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
      return {
        ok: false,
        reason: 'permission_denied',
        message: gpsFailureMessage('permission_denied'),
      };
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const coords = position.coords;
    const fix: GpsFix = {
      lat: coords.latitude,
      lng: coords.longitude,
      accuracyMeters:
        typeof coords.accuracy === 'number' && Number.isFinite(coords.accuracy)
          ? coords.accuracy
          : undefined,
      heading:
        typeof coords.heading === 'number' && Number.isFinite(coords.heading)
          ? coords.heading
          : undefined,
      speedMps:
        typeof coords.speed === 'number' && Number.isFinite(coords.speed)
          ? coords.speed
          : undefined,
      recordedAtMs: position.timestamp || Date.now(),
    };

    if (!isValidGpsFix(fix)) {
      return { ok: false, reason: 'invalid', message: gpsFailureMessage('invalid') };
    }
    return { ok: true, fix };
  } catch {
    return { ok: false, reason: 'unavailable', message: gpsFailureMessage('unavailable') };
  }
}
