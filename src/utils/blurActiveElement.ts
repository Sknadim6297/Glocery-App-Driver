import { Keyboard, Platform } from 'react-native';

type Blurable = {
  blur?: () => void;
};

/**
 * Clears keyboard / DOM focus before a screen is hidden with aria-hidden.
 * Prevents the web a11y warning: focused descendant inside aria-hidden ancestor.
 */
export function blurActiveElement() {
  Keyboard.dismiss();

  if (Platform.OS !== 'web') return;
  if (typeof document === 'undefined') return;

  const active = document.activeElement;
  if (active instanceof HTMLElement) {
    active.blur();
  }
}

/** Blur a list of input refs (OTP boxes, etc.) then the active DOM node. */
export function blurTextInputs(inputs: Array<Blurable | null | undefined>) {
  for (const input of inputs) {
    input?.blur?.();
  }
  blurActiveElement();
}
