/** Secure persistence for each driver's backend-issued active duty shift. */
const SHIFT_ID_KEY = 'mayapur.driver.duty.shiftId';
export async function canPersistDutyShift(driverIdentity: string): Promise<boolean> {
  if (!driverIdentity || typeof document !== 'undefined') return false;
  try {
    const SecureStore = await import('expo-secure-store');
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

function driverShiftKey(driverIdentity: string): string {
  // Session phone numbers are normalized to digits at sign-in.
  return `${SHIFT_ID_KEY}.${driverIdentity}`;
}

function readLegacyShiftId(raw: string | null, driverIdentity: string): string | null {
  if (!raw) return null;
  try {
    const record = JSON.parse(raw);
    return record?.driverIdentity === driverIdentity && typeof record.shiftId === 'string'
      ? record.shiftId.trim() || null
      : null;
  } catch {
    return null;
  }
}

export async function readSecureDutyShiftId(driverIdentity: string): Promise<string | null> {
  if (!driverIdentity || typeof document !== 'undefined') return null;

  try {
    const SecureStore = await import('expo-secure-store');
    const shiftId = await SecureStore.getItemAsync(driverShiftKey(driverIdentity));
    return shiftId ?? readLegacyShiftId(await SecureStore.getItemAsync(SHIFT_ID_KEY), driverIdentity);
  } catch {
    return null;
  }
}

export async function writeSecureDutyShiftId(shiftId: string, driverIdentity: string): Promise<boolean> {
  if (!shiftId.trim() || !driverIdentity || typeof document !== 'undefined') return false;

  try {
    const SecureStore = await import('expo-secure-store');
    await SecureStore.setItemAsync(driverShiftKey(driverIdentity), shiftId);
    return true;
  } catch {
    return false;
  }
}

export async function clearSecureDutyShiftId(driverIdentity: string): Promise<void> {
  if (!driverIdentity || typeof document !== 'undefined') return;

  try {
    const SecureStore = await import('expo-secure-store');
    const legacyRecord = await SecureStore.getItemAsync(SHIFT_ID_KEY);
    if (readLegacyShiftId(legacyRecord, driverIdentity)) {
      await SecureStore.deleteItemAsync(SHIFT_ID_KEY);
    }
    await SecureStore.deleteItemAsync(driverShiftKey(driverIdentity));
  } catch {
    // The confirmed server checkout still ends duty if local cleanup fails.
  }
}
