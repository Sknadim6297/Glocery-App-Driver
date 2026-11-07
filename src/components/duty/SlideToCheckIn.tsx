import { useCallback } from 'react';

import { SlideToConfirm } from '@/components/ui/SlideToConfirm';
import { CHECK_IN_SLIDE_THRESHOLD } from '@/constants/dutyDemo';
import { isSlideConfirmComplete } from '@/constants/slideConfirm';
import { isSlideComplete } from '@/duty/demoDutyState';

type SlideToCheckInProps = {
  disabled?: boolean;
  onComplete: (progress: number) => void;
  label?: string;
};

/**
 * Duty check-in wrapper around the shared SlideToConfirm control.
 * Incomplete swipes snap back. Tap alone does not complete.
 */
export function SlideToCheckIn({
  disabled = false,
  onComplete,
  label = 'Slide to start duty',
}: SlideToCheckInProps) {
  const onConfirm = useCallback(() => {
    onComplete(1);
  }, [onComplete]);

  return (
    <SlideToConfirm
      label={label}
      resetKey="duty-check-in"
      disabled={disabled}
      onConfirm={onConfirm}
      testID="slide-to-check-in"
      accessibilityHint="Swipe right to check in at your assigned store. Incomplete swipe cancels."
    />
  );
}

/** Exported for unit tests without mounting gestures. */
export function evaluateSlideProgress(progress: number): boolean {
  return (
    isSlideComplete(progress, CHECK_IN_SLIDE_THRESHOLD) &&
    isSlideConfirmComplete(progress)
  );
}
