/**
 * Pure helpers for duty-gated location heartbeats.
 * Never invents coordinates — callers must supply real GPS fixes.
 */

export const LOCATION_HEARTBEAT_INTERVAL_MS = 30_000;

/** Skip re-POST when movement is below this (meters) and age is fresh. */
export const LOCATION_MIN_MOVE_METERS = 8;

export type GpsFix = {
  lat: number;
  lng: number;
  accuracyMeters?: number;
  heading?: number;
  speedMps?: number;
  recordedAtMs: number;
};

export type HeartbeatEligibility = {
  isCheckedIn: boolean;
  approvalOk: boolean;
  liveApiEnabled: boolean;
};

export function isLocationHeartbeatEligible(input: HeartbeatEligibility): boolean {
  return input.isCheckedIn && input.approvalOk && input.liveApiEnabled;
}

export function isValidGpsFix(fix: GpsFix | null | undefined): fix is GpsFix {
  if (!fix) return false;
  if (!Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) return false;
  if (Math.abs(fix.lat) > 90 || Math.abs(fix.lng) > 180) return false;
  // Reject exact 0,0 as almost always a GPS failure — do not treat as real.
  if (fix.lat === 0 && fix.lng === 0) return false;
  return true;
}

export type GpsReadFailureReason = 'web' | 'permission_denied' | 'unavailable' | 'invalid';

export function gpsFailureMessage(reason: GpsReadFailureReason): string {
  switch (reason) {
    case 'web':
      return 'Location is not available on web.';
    case 'permission_denied':
      return 'Location permission is required. Enable it in system settings and try again.';
    case 'unavailable':
      return 'Unable to read GPS right now. Move outdoors or wait for a signal, then retry.';
    case 'invalid':
      return 'GPS returned an invalid fix. Retry in a moment.';
  }
}

/** Haversine distance in meters. */
export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * True when we should skip the API call (duplicate / no movement).
 * Always allow first fix; never skip invalid fixes (caller must not send those).
 */
export function shouldSkipHeartbeatSend(
  prev: GpsFix | null,
  next: GpsFix,
  minMoveMeters = LOCATION_MIN_MOVE_METERS,
): boolean {
  if (!prev) return false;
  return distanceMeters(prev, next) < minMoveMeters;
}

export function buildHeartbeatBody(
  fix: GpsFix,
  orderId?: string | null,
): {
  lat: number;
  lng: number;
  accuracyMeters?: number;
  heading?: number;
  speedMps?: number;
  orderId?: string;
  recordedAt: string;
} {
  const body: {
    lat: number;
    lng: number;
    accuracyMeters?: number;
    heading?: number;
    speedMps?: number;
    orderId?: string;
    recordedAt: string;
  } = {
    lat: fix.lat,
    lng: fix.lng,
    recordedAt: new Date(fix.recordedAtMs).toISOString(),
  };
  if (fix.accuracyMeters != null && Number.isFinite(fix.accuracyMeters)) {
    body.accuracyMeters = fix.accuracyMeters;
  }
  if (fix.heading != null && Number.isFinite(fix.heading)) {
    body.heading = fix.heading;
  }
  if (fix.speedMps != null && Number.isFinite(fix.speedMps)) {
    body.speedMps = fix.speedMps;
  }
  if (orderId && orderId.trim()) {
    body.orderId = orderId.trim();
  }
  return body;
}
