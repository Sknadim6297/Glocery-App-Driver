import { useCallback, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { CHECK_IN_SLIDE_THRESHOLD } from '@/constants/dutyDemo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { isSlideComplete } from '@/duty/demoDutyState';

type SlideToCheckInProps = {
  disabled?: boolean;
  onComplete: (progress: number) => void;
  label?: string;
};

const TRACK_HEIGHT = 56;
const THUMB = 48;
const SPRING = { damping: 18, stiffness: 220 };
const SLIDE_THRESHOLD = CHECK_IN_SLIDE_THRESHOLD;

/**
 * Deliberate horizontal swipe to check in.
 * Incomplete swipes snap back. Tap alone does not complete — use a11y confirm.
 */
export function SlideToCheckIn({
  disabled = false,
  onComplete,
  label = 'Slide to Check In',
}: SlideToCheckInProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);
  const maxTravel = Math.max(trackWidth - THUMB - 8, 0); // 4px inset each side

  const finish = useCallback(
    (progress: number) => {
      if (disabled) return;
      onComplete(progress);
    },
    [disabled, onComplete],
  );

  const pan = Gesture.Pan()
    .enabled(!disabled && maxTravel > 0)
    .activeOffsetX(12)
    .failOffsetY([-18, 18])
    .onBegin(() => {
      startX.value = translateX.value;
    })
    .onUpdate((event) => {
      const next = Math.min(Math.max(startX.value + event.translationX, 0), maxTravel);
      translateX.value = next;
    })
    .onEnd(() => {
      const progress = maxTravel > 0 ? translateX.value / maxTravel : 0;
      if (progress >= SLIDE_THRESHOLD) {
        translateX.value = withSpring(maxTravel, SPRING);
        runOnJS(finish)(progress);
      } else {
        translateX.value = withSpring(0, SPRING);
      }
    });

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const fillStyle = useAnimatedStyle(() => ({
    width: translateX.value + THUMB / 2,
  }));

  function onTrackLayout(event: LayoutChangeEvent) {
    setTrackWidth(event.nativeEvent.layout.width);
  }

  return (
    <View style={styles.wrap} testID="slide-to-check-in">
      <View
        style={[styles.track, disabled && styles.trackDisabled]}
        onLayout={onTrackLayout}
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityHint="Swipe right to check in at your assigned store. Incomplete swipe cancels."
        accessibilityState={{ disabled }}>
        <Animated.View style={[styles.fill, fillStyle]} />
        <Text style={styles.trackLabel} pointerEvents="none">
          {label}
        </Text>
        <GestureDetector gesture={pan}>
          <Animated.View
            style={[styles.thumb, thumbStyle, disabled && styles.thumbDisabled]}
            testID="slide-to-check-in-thumb">
            <View style={styles.thumbChevron} />
            <View style={[styles.thumbChevron, styles.thumbChevronSecond]} />
          </Animated.View>
        </GestureDetector>
      </View>
    </View>
  );
}

/** Exported for unit tests without mounting gestures. */
export function evaluateSlideProgress(progress: number): boolean {
  return isSlideComplete(progress, CHECK_IN_SLIDE_THRESHOLD);
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.sm,
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: radii.pill,
    backgroundColor: colors.ink,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  trackDisabled: {
    opacity: 0.5,
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#2A3344',
    borderTopLeftRadius: radii.pill,
    borderBottomLeftRadius: radii.pill,
  },
  trackLabel: {
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.white,
    paddingHorizontal: THUMB + space.md,
  },
  thumb: {
    position: 'absolute',
    left: 4,
    top: (TRACK_HEIGHT - THUMB) / 2,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 2,
  },
  thumbDisabled: {
    backgroundColor: colors.border,
  },
  thumbChevron: {
    width: 7,
    height: 7,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderColor: colors.ink,
    transform: [{ rotate: '45deg' }],
  },
  thumbChevronSecond: {
    opacity: 0.45,
    marginLeft: -2,
  },
});
