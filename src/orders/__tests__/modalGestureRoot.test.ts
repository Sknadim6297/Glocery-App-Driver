import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

/**
 * Android RN Modal windows sit outside the app GestureHandlerRootView.
 * Any SlideToConfirm inside a Modal must remount its own root or pans fail in release APKs.
 */
describe('Modal slide gesture roots (Android)', () => {
  const files = [
    '../../components/driver/PickupConfirmModal.tsx',
    '../../components/driver/PieceReviewConfirmModal.tsx',
    '../../components/driver/ProofPhotoConfirmModal.tsx',
    '../../components/driver/StoreHandoverModal.tsx',
    '../../components/driver/CompleteDeliveryModal.tsx',
  ] as const;

  for (const relative of files) {
    it(`${relative} wraps Modal content with GestureHandlerRootView`, () => {
      const source = readFileSync(join(__dirname, relative), 'utf8');
      assert.match(source, /from 'react-native-gesture-handler'/);
      assert.match(source, /GestureHandlerRootView/);
      assert.match(source, /<Modal[\s\S]*GestureHandlerRootView[\s\S]*<\/Modal>/);
    });
  }
});
