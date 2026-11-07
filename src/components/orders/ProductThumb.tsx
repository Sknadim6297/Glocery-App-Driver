import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { colors, radii } from '@/constants/theme';
import { resolveProductImageUri } from '@/orders/mockDeliveryServices';

type ProductThumbProps = {
  imageUrl?: string | null;
  /** 40–56 dp. Defaults to the order-details size. */
  size?: number;
  label?: string;
  testID?: string;
};

/**
 * Small product image. Falls back to a local mark when the fixture has no URI
 * or the image fails to load, so the row never shows a broken image.
 */
export function ProductThumb({
  imageUrl,
  size = 48,
  label = 'Product',
  testID,
}: ProductThumbProps) {
  const uri = resolveProductImageUri(imageUrl);
  const [failed, setFailed] = useState(false);
  const frame = {
    width: size,
    height: size,
    borderRadius: radii.xs,
  };

  if (!uri || failed) {
    return (
      <View
        style={[styles.fallback, frame]}
        accessibilityLabel={`${label} placeholder`}
        testID={testID ? `${testID}-fallback` : 'product-thumb-fallback'}>
        <MaterialCommunityIcons
          name="shopping-outline"
          size={Math.max(16, Math.round(size * 0.42))}
          color={colors.textSecondary}
        />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={[styles.image, frame]}
      accessibilityLabel={label}
      accessibilityIgnoresInvertColors
      onError={() => setFailed(true)}
      testID={testID ?? 'product-thumb'}
    />
  );
}

const styles = StyleSheet.create({
  image: {
    backgroundColor: colors.softBackground,
  },
  fallback: {
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
