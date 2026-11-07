/**
 * Shared slide-to-confirm threshold for irreversible / stage-changing actions.
 * Matches the store duty check-in threshold so gesture feel stays consistent.
 */
export const SLIDE_CONFIRM_THRESHOLD = 0.85;

export function isSlideConfirmComplete(
  progress: number,
  threshold = SLIDE_CONFIRM_THRESHOLD,
): boolean {
  if (!Number.isFinite(progress)) return false;
  return progress >= threshold;
}
