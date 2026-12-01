/**
 * Notifies the app shell when the live session must be cleared (refresh failed).
 * Registration draft persistence is intentionally left intact.
 */

type SessionInvalidHandler = () => void | Promise<void>;

let handler: SessionInvalidHandler | null = null;

export function setSessionInvalidHandler(next: SessionInvalidHandler | null): void {
  handler = next;
}

export async function notifySessionInvalid(): Promise<void> {
  if (!handler) return;
  await handler();
}
