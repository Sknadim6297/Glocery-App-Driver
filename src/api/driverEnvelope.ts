/**
 * Driver API response envelope — confirmed via live validation responses (2026-12-01).
 * Shape: { Status: "Success" | "Failed", Message: string, ErrorCode?: string, ... }
 */

export type DriverApiStatus = 'Success' | 'Failed' | string;

export type DriverEnvelope = {
  Status?: DriverApiStatus;
  status?: DriverApiStatus;
  Message?: string;
  message?: string;
  ErrorCode?: string;
  errorCode?: string;
  [key: string]: unknown;
};

export function asDriverEnvelope(body: unknown): DriverEnvelope | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null;
  }
  return body as DriverEnvelope;
}

export function readDriverStatus(body: unknown): string | null {
  const env = asDriverEnvelope(body);
  if (!env) return null;
  const value = env.Status ?? env.status;
  return typeof value === 'string' ? value : null;
}

export function readDriverMessage(body: unknown): string | null {
  const env = asDriverEnvelope(body);
  if (!env) return null;
  const value = env.Message ?? env.message;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function readDriverErrorCode(body: unknown): string | null {
  const env = asDriverEnvelope(body);
  if (!env) return null;
  const value = env.ErrorCode ?? env.errorCode;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function isDriverSuccessStatus(body: unknown): boolean {
  return readDriverStatus(body) === 'Success';
}

/**
 * Live verify-otp Success (2026-12-01) returns tokens without `Status: "Success"`:
 * `{ Message: "Verified", accessToken, refreshToken, expiresInSeconds, driver }`.
 * Treat HTTP success + usable accessToken as verified; reject explicit Failed status.
 */
export function isDriverVerifyOtpSuccess(body: unknown, httpOk: boolean): boolean {
  if (!httpOk) return false;
  const status = readDriverStatus(body);
  if (status != null && status !== 'Success') {
    return false;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return false;
  }
  const record = body as Record<string, unknown>;
  const access =
    (typeof record.accessToken === 'string' && record.accessToken) ||
    (typeof record.AccessToken === 'string' && record.AccessToken) ||
    (typeof record.access_token === 'string' && record.access_token) ||
    null;
  return typeof access === 'string' && access.trim().length >= 16;
}

function readOptionalStatusField(
  record: Record<string, unknown>,
  names: string[],
): string | null {
  for (const name of names) {
    const value = record[name];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

/**
 * Live POST /registration save (observed 2026-12-02) returns HTTP 200 without
 * `Status: "Success"`:
 * `{ approvalStatus: "pending", registrationStatus: "draft" }`.
 * Accept HTTP success + status fields; reject explicit Failed.
 */
export function isDriverRegistrationSaveSuccess(body: unknown, httpOk: boolean): boolean {
  if (!httpOk) return false;
  const status = readDriverStatus(body);
  if (status != null && status !== 'Success') {
    return false;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return false;
  }
  const record = body as Record<string, unknown>;
  const approval = readOptionalStatusField(record, ['approvalStatus', 'ApprovalStatus']);
  const registration = readOptionalStatusField(record, [
    'registrationStatus',
    'RegistrationStatus',
  ]);
  return approval != null || registration != null;
}

export function readRegistrationSaveStatuses(body: unknown): {
  approvalStatus: string | null;
  registrationStatus: string | null;
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { approvalStatus: null, registrationStatus: null };
  }
  const record = body as Record<string, unknown>;
  return {
    approvalStatus: readOptionalStatusField(record, ['approvalStatus', 'ApprovalStatus']),
    registrationStatus: readOptionalStatusField(record, [
      'registrationStatus',
      'RegistrationStatus',
    ]),
  };
}

/** Normalize registrationStatus tokens from save/submit or GET /me. */
export function normalizeRegistrationStatusToken(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

/**
 * Confirmed submit success (ASP.NET Registration controller):
 * HTTP 200 + registrationStatus === "submitted".
 * Do not treat save's approvalStatus "pending" alone as submit confirmation.
 */
export function isDriverRegistrationSubmitSuccess(body: unknown, httpOk: boolean): boolean {
  if (!httpOk) return false;
  const status = readDriverStatus(body);
  if (status != null && status !== 'Success') {
    return false;
  }
  const statuses = readRegistrationSaveStatuses(body);
  return normalizeRegistrationStatusToken(statuses.registrationStatus) === 'submitted';
}

export function isRegistrationStatusSubmitted(value: string | null | undefined): boolean {
  return normalizeRegistrationStatusToken(value) === 'submitted';
}

function readDutyStatusField(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  return readOptionalStatusField(record, ['dutyStatus', 'DutyStatus', 'duty', 'Duty']);
}

function normalizeDutyStatusToken(value: string | null | undefined): string {
  return normalizeRegistrationStatusToken(value);
}

function isCheckedInDutyToken(token: string): boolean {
  return (
    token.includes('check_in') ||
    token.includes('checked_in') ||
    token === 'on_duty' ||
    token === 'onduty' ||
    token === 'online'
  );
}

function isCheckedOutDutyToken(token: string): boolean {
  return (
    token.includes('check_out') ||
    token.includes('checked_out') ||
    token === 'off_duty' ||
    token === 'offduty' ||
    token === 'offline'
  );
}

/**
 * Live POST /duty/check-in (observed): HTTP 200 + `{ "dutyStatus": "checked_in" }`
 * without `Status` / `Message`. Do not treat bare HTTP 200 as success.
 */
export function isDriverDutyCheckInSuccess(body: unknown, httpOk: boolean): boolean {
  if (!httpOk) return false;
  const status = readDriverStatus(body);
  if (status != null && status !== 'Success') {
    return false;
  }
  const duty = normalizeDutyStatusToken(readDutyStatusField(body));
  if (isCheckedOutDutyToken(duty)) return false;
  if (status === 'Success') return true;
  return duty.length > 0 && isCheckedInDutyToken(duty);
}

/**
 * Live POST /duty/check-out: HTTP 200 + dutyStatus checked_out (same sparse contract).
 */
export function isDriverDutyCheckOutSuccess(body: unknown, httpOk: boolean): boolean {
  if (!httpOk) return false;
  const status = readDriverStatus(body);
  if (status != null && status !== 'Success') {
    return false;
  }
  const duty = normalizeDutyStatusToken(readDutyStatusField(body));
  if (isCheckedInDutyToken(duty)) return false;
  if (status === 'Success') return true;
  return duty.length > 0 && isCheckedOutDutyToken(duty);
}

export function readDutyStatusFromBody(body: unknown): string | null {
  return readDutyStatusField(body);
}

function asObjectRecord(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  return body as Record<string, unknown>;
}

function readOrderMutationToken(body: unknown): string {
  const root = asObjectRecord(body);
  if (!root) return '';
  const nested =
    asObjectRecord(root.order) ??
    asObjectRecord(root.Order) ??
    asObjectRecord(root.assignment) ??
    asObjectRecord(root.Assignment) ??
    root;
  const raw =
    readOptionalStatusField(nested, [
      'stage',
      'Stage',
      'deliveryStage',
      'DeliveryStage',
      'orderStatus',
      'OrderStatus',
      'assignmentStatus',
      'AssignmentStatus',
      'status',
      'Status',
    ]) ??
    readOptionalStatusField(root, [
      'stage',
      'Stage',
      'orderStatus',
      'OrderStatus',
      'assignmentStatus',
      'AssignmentStatus',
    ]);
  return normalizeRegistrationStatusToken(raw);
}

function isAcceptSuccessToken(token: string): boolean {
  if (!token) return false;
  if (token === 'failed' || token === 'error' || token.includes('reject')) return false;
  return (
    token === 'success' ||
    token.includes('accept') ||
    token === 'arrived_pickup' ||
    token === 'picked_up' ||
    token === 'en_route' ||
    token === 'arrived_customer' ||
    token === 'on_the_way' ||
    token === 'ontheway'
  );
}

function isRejectSuccessToken(token: string): boolean {
  if (!token) return false;
  if (token === 'failed' || token === 'error') return false;
  return (
    token === 'success' ||
    token.includes('reject') ||
    token.includes('declin') ||
    token.includes('cancel')
  );
}

/**
 * Live POST /orders/{id}/accept may omit `Status: "Success"` (same class of bug as duty check-in).
 * Accept HTTP 2xx + accept markers only — never bare HTTP 200 with an empty/unknown body.
 */
export function isDriverOrderAcceptSuccess(body: unknown, httpOk: boolean): boolean {
  if (!httpOk) return false;
  const status = readDriverStatus(body);
  if (status != null) {
    const normalized = normalizeRegistrationStatusToken(status);
    if (normalized === 'failed' || normalized === 'error') return false;
    if (isAcceptSuccessToken(normalized)) return true;
  }
  const message = (readDriverMessage(body) ?? '').toLowerCase();
  if (message.includes('accept')) return true;

  const root = asObjectRecord(body);
  if (root && root.accepted === true) return true;

  return isAcceptSuccessToken(readOrderMutationToken(body));
}

/**
 * Live POST /orders/{id}/reject — sparse success without Status Success.
 */
export function isDriverOrderRejectSuccess(body: unknown, httpOk: boolean): boolean {
  if (!httpOk) return false;
  const status = readDriverStatus(body);
  if (status != null) {
    const normalized = normalizeRegistrationStatusToken(status);
    if (normalized === 'failed' || normalized === 'error') return false;
    if (isRejectSuccessToken(normalized)) return true;
  }
  const message = (readDriverMessage(body) ?? '').toLowerCase();
  if (message.includes('reject') || message.includes('declin')) return true;
  if (rootHasRejectedFlag(body)) return true;
  return isRejectSuccessToken(readOrderMutationToken(body));
}

function rootHasRejectedFlag(body: unknown): boolean {
  const root = asObjectRecord(body);
  return Boolean(root && (root.rejected === true || root.declined === true));
}

/** Backend already accepted this assignment for the driver — reconcile locally. */
export function isDriverOrderAlreadyAccepted(
  body: unknown,
  httpStatus: number,
): boolean {
  const message = (readDriverMessage(body) ?? '').toLowerCase();
  const code = (readDriverErrorCode(body) ?? '').toLowerCase();
  // Another driver took the offer — not our acceptance.
  if (
    code.includes('order_taken') ||
    message.includes('another driver') ||
    message.includes('taken by')
  ) {
    return false;
  }
  if (
    message.includes('already accept') ||
    code.includes('already_accept') ||
    code === 'already_accepted'
  ) {
    return true;
  }
  if (httpStatus === 409 && (message.includes('already') || code.includes('already'))) {
    return true;
  }
  return false;
}
