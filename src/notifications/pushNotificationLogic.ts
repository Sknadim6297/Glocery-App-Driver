/**
 * Pure helpers for push registration + incoming-order payload parsing.
 * Never invents tokens or order ids.
 */

export type PushPlatform = 'android' | 'ios' | 'web';

/**
 * Expo Go (SDK 53+) removes Android remote push from expo-notifications and
 * throws on addPushTokenListener / channel setup. Dev clients and production builds are fine.
 */
export function isExpoGoRemotePushUnavailable(env: {
  appOwnership?: string | null;
  executionEnvironment?: string | null;
}): boolean {
  if (env.appOwnership === 'expo') return true;
  if (env.executionEnvironment === 'storeClient') return true;
  return false;
}

export type ParsedIncomingOrderPush = {
  orderId: string | null;
  assignmentId: string | null;
  assignmentVersion: string | null;
  isIncomingOrderHint: boolean;
};

const INCOMING_HINTS = new Set([
  'incoming_order',
  'incomingorder',
  'new_order',
  'neworder',
  'order_request',
  'orderrequest',
  'assignment',
  'order_assigned',
  'orderassigned',
]);

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readString(source: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
}

/** Map RN Platform.OS into PROPOSED push platform enum. */
export function mapPushPlatform(os: string): PushPlatform | null {
  if (os === 'android' || os === 'ios' || os === 'web') return os;
  return null;
}

/**
 * Parse notification data for an order assignment / incoming request.
 * Unverified until backend documents exact payload keys.
 */
export function parseIncomingOrderPushData(data: unknown): ParsedIncomingOrderPush {
  const root = asRecord(data);
  if (!root) {
    return { orderId: null, assignmentId: null, assignmentVersion: null, isIncomingOrderHint: false };
  }
  const nested = asRecord(root.data) ?? asRecord(root.payload) ?? null;
  const sources = nested ? [root, nested] : [root];

  let orderId: string | null = null;
  let assignmentId: string | null = null;
  let assignmentVersion: string | null = null;
  let hint = false;
  for (const source of sources) {
    if (!orderId) {
      orderId = readString(source, [
        'orderId',
        'OrderId',
        'order_id',
      ]);
    }
    if (!assignmentId) {
      assignmentId = readString(source, ['assignmentId', 'AssignmentId', 'assignment_id']);
    }
    if (!assignmentVersion) {
      assignmentVersion = readString(source, [
        'assignmentVersion',
        'AssignmentVersion',
        'assignment_version',
      ]);
    }
    const type = readString(source, ['type', 'Type', 'event', 'Event', 'action', 'Action']);
    if (type && INCOMING_HINTS.has(type.toLowerCase().replace(/[\s-]/g, '_'))) {
      hint = true;
    }
    if (type && INCOMING_HINTS.has(type.toLowerCase().replace(/[\s-]/g, ''))) {
      hint = true;
    }
  }
  if (orderId || assignmentId || assignmentVersion) hint = true;
  return { orderId, assignmentId, assignmentVersion, isIncomingOrderHint: hint };
}

export function shouldRegisterPushToken(prevToken: string | null, nextToken: string): boolean {
  const trimmed = nextToken.trim();
  if (!trimmed) return false;
  return prevToken !== trimmed;
}
