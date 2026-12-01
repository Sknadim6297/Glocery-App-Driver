/**
 * Process-wide heartbeat timer guard — prevents duplicate intervals across remounts.
 */

type TimerHandle = ReturnType<typeof setInterval>;

let intervalHandle: TimerHandle | null = null;
let inFlight = false;
let started = false;

export function isLocationHeartbeatTimerRunning(): boolean {
  return intervalHandle != null;
}

export function isLocationHeartbeatInFlight(): boolean {
  return inFlight;
}

export function setLocationHeartbeatInFlight(next: boolean): void {
  inFlight = next;
}

export function startLocationHeartbeatTimer(
  intervalMs: number,
  tick: () => void,
): boolean {
  if (intervalHandle != null) {
    return false;
  }
  started = true;
  intervalHandle = setInterval(() => {
    tick();
  }, intervalMs);
  return true;
}

export function stopLocationHeartbeatTimer(): void {
  if (intervalHandle != null) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
  inFlight = false;
  started = false;
}

export function wasLocationHeartbeatStarted(): boolean {
  return started || intervalHandle != null;
}

/** Test-only reset. */
export function resetLocationHeartbeatRuntimeForTests(): void {
  stopLocationHeartbeatTimer();
}
