/**
 * Local registration markers are intentionally inert.
 * Backend RegistrationStatus / ApprovalStatus from GET /me are authoritative.
 * Kept as no-op helpers so older call sites / tests compile without overriding status.
 */

type Kv = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
};

/** @deprecated Local pending markers must not override backend status. */
export function setLocalRegistrationStoreAdapter(_adapter: Kv | null): void {
  // no-op
}

/** @deprecated Never marks local pending over backend draft/unregistered. */
export async function markLocalRegistrationSubmitted(): Promise<void> {
  // no-op — do not persist a local pending override
}

export async function clearLocalRegistrationSubmitted(): Promise<void> {
  // no-op
}

/** Always false — UI must trust GET /me only. */
export async function isLocalRegistrationSubmitted(): Promise<boolean> {
  return false;
}

/** Test helper retained for compile compatibility with older tests. */
export function installSharedMemoryRegistrationStore(
  _seed: Record<string, string> = {},
): void {
  // no-op
}
