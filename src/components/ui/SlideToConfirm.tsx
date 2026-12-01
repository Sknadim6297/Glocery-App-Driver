/* Reanimated shared values are mutated by design; the React Compiler immutability
 * rule does not understand worklet/shared-value writes. */
/* eslint-disable react-hooks/immutability */

import { useCallback, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import {
  isSlideConfirmComplete,
  SLIDE_CONFIRM_THRESHOLD,
} from '@/constants/slideConfirm';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

type SlideToConfirmProps = {
  label: string;
  /**
   * Also pass as React `key` at the call site when possible.
   * Changing this value remounts/resets the control for a new order or action.
   */
  resetKey: string;
  disabled?: boolean;
  /** External busy lock (order transition / duplicate guard). */
  loading?: boolean;
  onConfirm: () => boolean | void | Promise<boolean | void>;
  testID?: string;
  accessibilityHint?: string;
  /** Optional status line under the track. */
  statusMessage?: string | null;
  statusTone?: 'neutral' | 'success' | 'danger';
  /** Visual tone — reject uses a danger accent thumb; worklet path unchanged. */
  variant?: 'default' | 'danger';
};

const TRACK_HEIGHT = 60;
const THUMB = 52;
const SPRING = { damping: 18, stiffness: 220 };
/** Numeric constant for worklets — never call JS helpers from the UI thread. */
const SLIDE_THRESHOLD = SLIDE_CONFIRM_THRESHOLD;

/**
 * Shared horizontal slide-to-confirm.
 * Ordinary taps on the track never fire. Incomplete swipes snap back.
 * Reduced-motion users get an explicit Confirm button instead of a swipe.
 */
export function SlideToConfirm({
  label,
  resetKey,
  disabled = false,
  loading = false,
  onConfirm,
  testID = 'slide-to-confirm',
  accessibilityHint = 'Swipe all the way right to confirm. Incomplete swipe cancels.',
  statusMessage = null,
  statusTone = 'neutral',
  variant = 'default',
}: SlideToConfirmProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [internalLoading, setInternalLoading] = useState(false);
  const [localStatus, setLocalStatus] = useState<string | null>(null);
  const [localTone, setLocalTone] = useState<'neutral' | 'success' | 'danger'>('neutral');
  const [fired, setFired] = useState(false);

  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);
  const maxTravelSV = useSharedValue(0);
  const lockedSV = useSharedValue(0);

  const busy = disabled || loading || internalLoading || fired;
  const maxTravel = Math.max(trackWidth - THUMB - 8, 0);

  useEffect(() => {
    maxTravelSV.value = maxTravel;
  }, [maxTravel, maxTravelSV]);

  useEffect(() => {
    lockedSV.value = busy ? 1 : 0;
  }, [busy, lockedSV]);

  // Call sites pass React `key={resetKey}` for a full remount; also snap the thumb if key is omitted.
  useEffect(() => {
    translateX.value = 0;
  }, [resetKey, translateX]);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled: boolean) => {
      if (mounted) setReduceMotion(Boolean(enabled));
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled: boolean) => {
      setReduceMotion(Boolean(enabled));
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const snapBack = useCallback(() => {
    translateX.value = withSpring(0, SPRING);
  }, [translateX]);

  const finish = useCallback(
    (progress: number) => {
      if (disabled || loading || internalLoading || fired) {
        snapBack();
        return;
      }
      if (!isSlideConfirmComplete(progress)) {
        snapBack();
        return;
      }

      setFired(true);
      setInternalLoading(true);
      setLocalStatus(null);

      void (async () => {
        try {
          const result = await onConfirm();
          if (result === false) {
            setLocalTone('danger');
            setLocalStatus('Could not confirm. Try again.');
            setFired(false);
            snapBack();
            setInternalLoading(false);
            return;
          }
          setLocalTone('success');
          setLocalStatus('Confirmed');
          setInternalLoading(false);
        } catch {
          setLocalTone('danger');
          setLocalStatus('Could not confirm. Try again.');
          setFired(false);
          snapBack();
          setInternalLoading(false);
        }
      })();
    },
    [disabled, loading, internalLoading, fired, onConfirm, snapBack],
  );

  // Worklets only read shared values / numeric constants. Never call imported JS helpers here.
  const pan = Gesture.Pan()
    .enabled(!busy && maxTravel > 0 && !reduceMotion)
    .activeOffsetX(12)
    .failOffsetY([-18, 18])
    .onBegin(() => {
      'worklet';
      startX.value = translateX.value;
    })
    .onUpdate((event) => {
      'worklet';
      const travel = maxTravelSV.value;
      if (travel <= 0 || lockedSV.value === 1) return;
      const next = Math.min(Math.max(startX.value + event.translationX, 0), travel);
      translateX.value = next;
    })
    .onEnd(() => {
      'worklet';
      const travel = maxTravelSV.value;
      if (travel <= 0 || lockedSV.value === 1) {
        translateX.value = withSpring(0, SPRING);
        return;
      }
      const progress = translateX.value / travel;
      if (progress >= SLIDE_THRESHOLD) {
        translateX.value = withSpring(travel, SPRING);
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

  const displayStatus = statusMessage ?? localStatus;
  const displayTone = statusMessage ? statusTone : localTone;

  return (
    <View style={styles.wrap} testID={testID}>
      <View
        style={[styles.track, busy && styles.trackDisabled]}
        onLayout={onTrackLayout}
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityHint={`${accessibilityHint} Action key ${resetKey}.`}
        accessibilityState={{ disabled: busy, busy: internalLoading || loading }}
        testID={`${testID}-track`}>
        <Animated.View style={[styles.fill, fillStyle]} />
        <Text style={styles.trackLabel} pointerEvents="none" numberOfLines={1}>
          {internalLoading || loading ? 'Working…' : label}
        </Text>
        {internalLoading || loading ? (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : null}
        <GestureDetector gesture={pan}>
          <Animated.View
            style={[
              styles.thumb,
              variant === 'danger' && styles.thumbDanger,
              thumbStyle,
              busy && styles.thumbDisabled,
            ]}
            testID={`${testID}-thumb`}>
            <View
              style={[
                styles.thumbChevron,
                variant === 'danger' && styles.thumbChevronDanger,
              ]}
            />
            <View
              style={[
                styles.thumbChevron,
                styles.thumbChevronSecond,
                variant === 'danger' && styles.thumbChevronDanger,
              ]}
            />
          </Animated.View>
        </GestureDetector>
      </View>

      {reduceMotion ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Confirm: ${label}`}
          accessibilityHint="Activates the same confirmation as a completed swipe"
          disabled={busy}
          onPress={() => {
            finish(1);
          }}
          style={({ pressed }) => [
            styles.a11yBtn,
            variant === 'danger' && styles.a11yBtnDanger,
            busy && styles.a11yBtnDisabled,
            pressed && !busy && styles.pressed,
          ]}
          testID={`${testID}-a11y-confirm`}>
          <Text
            style={[
              styles.a11yBtnText,
              variant === 'danger' && styles.a11yBtnTextDanger,
            ]}>
            {internalLoading || loading ? 'Working…' : 'Confirm'}
          </Text>
        </Pressable>
      ) : null}

      {displayStatus ? (
        <Text
          style={[
            styles.status,
            displayTone === 'success' && styles.statusSuccess,
            displayTone === 'danger' && styles.statusDanger,
          ]}
          testID={`${testID}-status`}>
          {displayStatus}
        </Text>
      ) : null}
    </View>
  );
}

/** Pure helper for unit tests — tap progress never counts as complete. */
export function evaluateSlideConfirmProgress(progress: number): boolean {
  return isSlideConfirmComplete(progress, SLIDE_CONFIRM_THRESHOLD);
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    gap: space.sm,
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: radii.sm,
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
    backgroundColor: '#1A2230',
    borderTopLeftRadius: radii.sm,
    borderBottomLeftRadius: radii.sm,
  },
  trackLabel: {
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.white,
    paddingHorizontal: THUMB + space.md,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: space.md,
  },
  thumb: {
    position: 'absolute',
    left: 4,
    top: (TRACK_HEIGHT - THUMB) / 2,
    width: THUMB,
    height: THUMB,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 2,
  },
  thumbDanger: {
    backgroundColor: colors.danger,
  },
  thumbDisabled: {
    backgroundColor: colors.border,
  },
  thumbChevron: {
    width: 8,
    height: 8,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderColor: colors.ink,
    transform: [{ rotate: '45deg' }],
  },
  thumbChevronDanger: {
    borderColor: colors.white,
  },
  thumbChevronSecond: {
    opacity: 0.45,
    marginLeft: -2,
  },
  a11yBtn: {
    minHeight: 48,
    borderRadius: radii.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  a11yBtnDanger: {
    backgroundColor: colors.danger,
  },
  a11yBtnDisabled: {
    opacity: 0.45,
  },
  a11yBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  a11yBtnTextDanger: {
    color: colors.white,
  },
  status: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  statusSuccess: {
    color: colors.onlineTitle,
  },
  statusDanger: {
    color: colors.danger,
  },
  pressed: {
    opacity: 0.88,
  },
});
