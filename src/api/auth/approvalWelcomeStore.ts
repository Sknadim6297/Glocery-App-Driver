/**
 * Tracks whether the approved welcome screen was shown for a driver account.
 */

const STORAGE_PREFIX = 'mayapur.driver.approvalWelcomeSeen.';

async function readStore(): Promise<{
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
} | null> {
  try {
    if (typeof localStorage !== 'undefined') {
      return {
        getItem: async (key) => localStorage.getItem(key),
        setItem: async (key, value) => {
          localStorage.setItem(key, value);
        },
      };
    }
    const SecureStore = await import('expo-secure-store');
    return {
      getItem: (key) => SecureStore.getItemAsync(key),
      setItem: (key, value) => SecureStore.setItemAsync(key, value),
    };
  } catch {
    return null;
  }
}

function storageKey(driverId: string): string {
  return `${STORAGE_PREFIX}${driverId.trim() || 'unknown'}`;
}

export async function hasSeenApprovalWelcome(driverId: string | null | undefined): Promise<boolean> {
  if (!driverId?.trim()) return false;
  const store = await readStore();
  if (!store) return false;
  try {
    const value = await store.getItem(storageKey(driverId));
    return value === '1';
  } catch {
    return false;
  }
}

export async function markApprovalWelcomeSeen(driverId: string | null | undefined): Promise<void> {
  if (!driverId?.trim()) return;
  const store = await readStore();
  if (!store) return;
  try {
    await store.setItem(storageKey(driverId), '1');
  } catch {
    // best-effort
  }
}
