/**
 * App-wide session teardown hooks (logout + forced session invalidation).
 * Listeners must be idempotent and must not invent API Success.
 */

export type SessionTeardownListener = () => void | Promise<void>;

const listeners = new Set<SessionTeardownListener>();

export function addSessionTeardownListener(listener: SessionTeardownListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function runSessionTeardown(): Promise<void> {
  const snapshot = [...listeners];
  for (const listener of snapshot) {
    try {
      await listener();
    } catch {
      // Continue clearing remaining local state.
    }
  }
}

/** Test-only. */
export function clearSessionTeardownListenersForTests(): void {
  listeners.clear();
}
