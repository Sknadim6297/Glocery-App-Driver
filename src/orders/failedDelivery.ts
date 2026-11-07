/**
 * Failed Delivery & Return to Store — frontend workflow (local state only).
 *
 * NOT production policy enforcement. Does not send SMS, open tickets, or settle COD.
 *
 * --- Future backend contract ---
 * - Customer/store-side issue taxonomy synced from ops config
 * - Server validates issue against order ownership + current stage
 * - Attempt limits, contact logs, and geo proofs for unavailable/address cases
 * - Return authorization + store handover confirmation (store app / QR / PIN)
 * - COD: unpaid vs reconciliation ledger; never auto-credit earnings on failure
 * - Checkout blocked server-side while mandatory return / active trip open
 * - Audit logs: issue, retry, return stages, handover actor, device, timestamps
 * - Refunds/settlements finalized only by finance services — not the driver client
 */

import type {
  DemoActiveDelivery,
  DeliveryIssueReason,
  DeliveryIssueRecord,
  ReturnFlowState,
  ReturnStage,
} from '@/constants/dashboardDemo';

export const MAX_DELIVERY_RETRIES = 2;
export const MAX_CONTACT_ATTEMPTS = 5;

export const DELIVERY_ISSUE_REASONS: readonly DeliveryIssueReason[] = [
  'customer_unavailable',
  'customer_refused',
  'incorrect_address',
  'unable_to_contact',
  'security_access',
  'customer_cancellation',
  'damaged_items',
  'missing_items',
  'store_package_issue',
  'other',
] as const;

export const DELIVERY_ISSUE_LABELS: Record<DeliveryIssueReason, string> = {
  customer_unavailable: 'Customer unavailable',
  customer_refused: 'Customer refused delivery',
  incorrect_address: 'Incorrect address',
  unable_to_contact: 'Unable to contact customer',
  security_access: 'Security/access issue',
  customer_cancellation: 'Customer Requested Cancellation',
  damaged_items: 'Damaged item',
  missing_items: 'Missing item',
  store_package_issue: 'Store / Package Issue',
  other: 'Other',
};

export const RETURN_STAGES: readonly ReturnStage[] = [
  'return_initiated',
  'returning_to_store',
  'arrived_at_store',
  'handover_pending',
] as const;

export const RETURN_STAGE_LABELS: Record<ReturnStage, string> = {
  return_initiated: 'Return Initiated',
  returning_to_store: 'Returning to Store',
  arrived_at_store: 'Arrived at Store',
  handover_pending: 'Handover Confirmed',
  return_completed: 'Return Completed',
};

export function getReturnProgressIndex(stage: ReturnStage): number {
  const index = RETURN_STAGES.indexOf(stage as (typeof RETURN_STAGES)[number]);
  if (index >= 0) return index + 1;
  return stage === 'return_completed' ? RETURN_STAGES.length : 0;
}

export type IssuePolicy = {
  notesRequired: boolean;
  retryEligible: boolean;
  returnRequired: boolean;
  nextSteps: string;
};

export function getIssuePolicy(reason: DeliveryIssueReason): IssuePolicy {
  switch (reason) {
    case 'customer_unavailable':
      return {
        notesRequired: false,
        retryEligible: true,
        returnRequired: false,
        nextSteps:
          'Contact the customer if a number is available, then retry delivery or start a return when attempts are exhausted.',
      };
    case 'incorrect_address':
      return {
        notesRequired: false,
        retryEligible: true,
        returnRequired: false,
        nextSteps:
          'Confirm the address with the customer when possible, retry delivery, or return the order to the store.',
      };
    case 'unable_to_contact':
      return {
        notesRequired: false,
        retryEligible: true,
        returnRequired: false,
        nextSteps:
          'Try contacting the customer again, then retry delivery or start a return when attempts are exhausted.',
      };
    case 'security_access':
      return {
        notesRequired: false,
        retryEligible: true,
        returnRequired: false,
        nextSteps:
          'Retry when access is possible, or start a return if entry remains blocked after attempts.',
      };
    case 'customer_refused':
      return {
        notesRequired: false,
        retryEligible: false,
        returnRequired: true,
        nextSteps: 'Return the order to the assigned store and complete store handover.',
      };
    case 'customer_cancellation':
      return {
        notesRequired: false,
        retryEligible: false,
        returnRequired: true,
        nextSteps: 'Do not leave the package. Return it to the store for handover.',
      };
    case 'damaged_items':
      return {
        notesRequired: true,
        retryEligible: false,
        returnRequired: true,
        nextSteps: 'Document the damage in notes and return the package to the store.',
      };
    case 'missing_items':
      return {
        notesRequired: true,
        retryEligible: false,
        returnRequired: true,
        nextSteps: 'Note what is missing and return remaining items to the store.',
      };
    case 'store_package_issue':
      return {
        notesRequired: true,
        retryEligible: false,
        returnRequired: true,
        nextSteps: 'Return the package to the store for verification and handover.',
      };
    case 'other':
      return {
        notesRequired: true,
        retryEligible: false,
        returnRequired: true,
        nextSteps: 'Describe the issue, escalate to Support if needed, and return when required.',
      };
  }
}

export function validateIssueNotes(
  reason: DeliveryIssueReason,
  notes: string,
): { ok: true } | { ok: false; message: string } {
  const trimmed = notes.trim();
  const policy = getIssuePolicy(reason);
  if (policy.notesRequired && trimmed.length < 8) {
    return {
      ok: false,
      message: 'Add a short note (at least 8 characters) for this issue type.',
    };
  }
  if (trimmed.length > 400) {
    return { ok: false, message: 'Notes must be 400 characters or fewer.' };
  }
  return { ok: true };
}

export function isRetryEligible(issue: DeliveryIssueRecord, retryCount: number): boolean {
  if (!getIssuePolicy(issue.reason).retryEligible) return false;
  if (issue.status === 'returning' || issue.status === 'resolved_returned') return false;
  if (issue.status === 'resolved_failed') return false;
  return retryCount < MAX_DELIVERY_RETRIES;
}

export function isReturnRequired(issue: DeliveryIssueRecord, retryCount: number): boolean {
  const policy = getIssuePolicy(issue.reason);
  if (policy.returnRequired) return true;
  if (policy.retryEligible && retryCount >= MAX_DELIVERY_RETRIES) return true;
  return issue.status === 'returning';
}

export function canStartReturn(issue: DeliveryIssueRecord | null | undefined, retryCount: number): boolean {
  if (!issue) return false;
  if (issue.status === 'returning' || issue.status === 'resolved_returned') return false;
  const policy = getIssuePolicy(issue.reason);
  if (policy.returnRequired) return true;
  if (policy.retryEligible) return true; // optional return after contact/retry attempts
  return false;
}

export function getNextReturnStage(stage: ReturnStage): ReturnStage | null {
  switch (stage) {
    case 'return_initiated':
      return 'returning_to_store';
    case 'returning_to_store':
      return 'arrived_at_store';
    case 'arrived_at_store':
      return 'handover_pending';
    case 'handover_pending':
      return 'return_completed';
    case 'return_completed':
      return null;
  }
}

export function getReturnCtaLabel(stage: ReturnStage): string | null {
  switch (stage) {
    case 'return_initiated':
      return 'Begin Return to Store';
    case 'returning_to_store':
      return "I've Arrived at Store";
    case 'arrived_at_store':
      return 'Confirm Store Handover';
    case 'handover_pending':
      return 'Complete Return';
    case 'return_completed':
      return null;
  }
}

export function createIssueRecord(input: {
  orderId: string;
  reason: DeliveryIssueReason;
  notes: string;
  now?: number;
}): DeliveryIssueRecord {
  const policy = getIssuePolicy(input.reason);
  return {
    orderId: input.orderId,
    reason: input.reason,
    notes: input.notes.trim(),
    reportedAt: input.now ?? Date.now(),
    status: policy.retryEligible ? 'retry_eligible' : 'reported',
    escalated: false,
  };
}

export function createReturnFlow(orderId: string, reason: DeliveryIssueReason): ReturnFlowState {
  return {
    orderId,
    stage: 'return_initiated',
    reason,
    handoverConfirmed: false,
  };
}

/** Blocks successful Delivered completion while return/issue mandates apply. */
export function blocksSuccessfulDelivery(delivery: DemoActiveDelivery): boolean {
  if (delivery.returnFlow && delivery.returnFlow.stage !== 'return_completed') {
    return true;
  }
  if (delivery.issue && isReturnRequired(delivery.issue, delivery.retryCount ?? 0)) {
    const policy = getIssuePolicy(delivery.issue.reason);
    if (policy.returnRequired) return true;
    if ((delivery.retryCount ?? 0) >= MAX_DELIVERY_RETRIES) return true;
  }
  return false;
}

/** Checkout is blocked while any running order (including return-pending) remains. */
export function blocksCheckoutForDelivery(
  delivery: DemoActiveDelivery | null,
  runningCount = delivery != null ? 1 : 0,
): boolean {
  return runningCount > 0;
}

export function issueReasonLabel(reason: DeliveryIssueReason): string {
  return DELIVERY_ISSUE_LABELS[reason];
}
