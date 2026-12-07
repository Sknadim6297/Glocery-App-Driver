import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, typeScale } from '@/constants/theme';
import { resolveProductImageUri } from '@/orders/mockDeliveryServices';

type ProductThumbProps = {
  imageUrl?: string | null;
  /** 40–56 dp. Defaults to the order-details size. */
  size?: number;
  label?: string;
  liveMode?: boolean;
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
  liveMode = false,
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
        <Feather
          name="shopping-bag"
          size={Math.max(16, Math.round(size * 0.42))}
          color={colors.textSecondary}
        />
        {liveMode ? (
          <Text style={styles.unavailable} numberOfLines={2}>
            Image unavailable
          </Text>
        ) : null}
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
  unavailable: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size * 0.75,
    lineHeight: typeScale.caption.line * 0.75,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 2,
  },
});
