import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogo } from '@/components/ui/BrandLogo';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

const welcomeVideo = require('@/assets/videos/welcome-home.mp4');

/**
 * Driver Welcome — full-bleed looping video hero, brand-first, Get Started → /login.
 * Brand logo appears only on this screen.
 */
export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const tight = width <= 320;

  const player = useVideoPlayer(welcomeVideo, (instance) => {
    instance.loop = true;
    instance.muted = true;
    instance.audioMixingMode = 'mixWithOthers';
    instance.play();
  });

  useFocusEffect(
    useCallback(() => {
      player.play();
      return () => {
        player.pause();
      };
    }, [player]),
  );

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      <View style={styles.videoLayer} pointerEvents="none">
        <VideoView
          style={styles.video}
          player={player}
          contentFit="cover"
          nativeControls={false}
          fullscreenOptions={{ enable: false }}
          allowsPictureInPicture={false}
          accessible={false}
        />
        <LinearGradient
          colors={[
            'rgba(11, 18, 32, 0.18)',
            'rgba(11, 18, 32, 0.08)',
            'rgba(11, 18, 32, 0.42)',
            'rgba(11, 18, 32, 0.88)',
            'rgba(11, 18, 32, 0.97)',
          ]}
          locations={[0, 0.28, 0.55, 0.78, 1]}
          style={StyleSheet.absoluteFill}
        />
      </View>

      <View
        style={[
          styles.content,
          {
            paddingTop: insets.top + space.md,
            paddingBottom: Math.max(insets.bottom, space.lg) + space.md,
            paddingHorizontal: tight ? space.lg : space.xl,
          },
        ]}>
        <View style={styles.topBrand}>
          <View style={styles.logoPlate}>
            <BrandLogo height={compact ? 46 : 56} radius={12} />
          </View>
        </View>

        <View style={styles.spacer} />

        <View style={styles.copy}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.15}
            style={[
              styles.headline,
              compact && styles.headlineCompact,
              tight && styles.headlineTight,
            ]}>
            Deliver for Mayapur Bazaar
          </Text>

          <Text
            maxFontSizeMultiplier={1.25}
            style={[styles.supporting, compact && styles.supportingCompact]}>
            Check in at your assigned store, accept grocery deliveries, and track earnings in one
            partner app.
          </Text>

          <PrimaryButton
            label="Get Started"
            onPress={() => router.push('/login')}
            accessibilityLabel="Get Started"
            testID="welcome-get-started"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.ink,
  },
  videoLayer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.ink,
  },
  video: {
    width: '100%',
    height: '100%',
  },
  content: {
    flex: 1,
  },
  topBrand: {
    alignItems: 'flex-start',
  },
  logoPlate: {
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    overflow: 'hidden',
  },
  spacer: {
    flex: 1,
    minHeight: space.xl,
  },
  copy: {
    alignItems: 'flex-start',
    gap: space.md,
    maxWidth: 430,
    width: '100%',
  },
  headline: {
    fontFamily: fonts.extrabold,
    fontSize: 40,
    lineHeight: 44,
    color: colors.white,
    letterSpacing: -1.1,
  },
  headlineCompact: {
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -0.9,
  },
  headlineTight: {
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.7,
  },
  supporting: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: 'rgba(255, 255, 255, 0.86)',
    maxWidth: 360,
    marginBottom: space.sm,
  },
  supportingCompact: {
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
  },
});
