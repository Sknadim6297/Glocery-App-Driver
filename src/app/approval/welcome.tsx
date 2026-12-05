import { Feather } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchDriverMe } from '@/api/auth/driverAuthClient';
import {
  hasSeenApprovalWelcome,
  markApprovalWelcomeSeen,
} from '@/api/auth/approvalWelcomeStore';
import {
  inferApprovalStatus,
  inferDutyStatus,
  mapDriverMeProfile,
} from '@/api/auth/driverProfile';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, fonts, layout, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { resolveAccessRedirect } from '@/navigation/accessGuard';

/**
 * One-time approved welcome — shown once per driver account after approval.
 */
export default function ApprovalWelcomeScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useDemoSession();
  const liveAuth = isLiveDriverAuthEnabled();
  const { approvalStatus, dutyStatus, applyLiveProfileStatuses } = useDemoDuty();
  const [driverName, setDriverName] = useState<string | null>(null);
  const [driverId, setDriverId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [alreadySeen, setAlreadySeen] = useState(false);
  const scale = useRef(new Animated.Value(0.72)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(0)).current;

  const gate = resolveAccessRedirect({
    signedIn: session.signedIn,
    approvalStatus,
    dutyStatus,
    pathname: '/approval/welcome',
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!liveAuth) {
        if (!cancelled) {
          setDriverName('Partner');
          setReady(true);
        }
        return;
      }
      const me = await fetchDriverMe();
      if (cancelled) return;
      if (me.ok) {
        const profile = mapDriverMeProfile(me.body);
        const nextApproval = inferApprovalStatus(profile);
        applyLiveProfileStatuses({
          approvalStatus: nextApproval,
          dutyStatus: inferDutyStatus(profile),
        });
        setDriverId(profile.driverId);
        setDriverName(
          profile.fullName?.trim() || profile.displayName?.trim() || 'Partner',
        );
        if (nextApproval === 'approved') {
          const seen = await hasSeenApprovalWelcome(profile.driverId);
          if (!cancelled) setAlreadySeen(seen);
        }
      }
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyLiveProfileStatuses, liveAuth]);

  useEffect(() => {
    if (!ready || alreadySeen || approvalStatus !== 'approved') return;
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 6,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(180),
        Animated.spring(checkScale, {
          toValue: 1,
          friction: 5,
          tension: 90,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [alreadySeen, approvalStatus, checkScale, opacity, ready, scale]);

  const onStartJourney = useCallback(() => {
    void (async () => {
      await markApprovalWelcomeSeen(driverId);
      router.replace('/duty/check-in');
    })();
  }, [driverId]);

  const displayName = useMemo(
    () => driverName?.trim() || 'Partner',
    [driverName],
  );

  if (!session.signedIn) {
    return <Redirect href="/welcome" />;
  }
  if (gate) {
    return <Redirect href={gate as '/approval/status'} />;
  }
  if (!ready) {
    return <View style={styles.screen} testID="approval-welcome-loading" />;
  }
  if (alreadySeen || approvalStatus !== 'approved') {
    return <Redirect href="/duty/check-in" />;
  }

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: insets.top + space.xl,
          paddingBottom: Math.max(insets.bottom, space.lg) + space.lg,
        },
      ]}
      testID="approval-welcome-screen">
      <StatusBar style="dark" />
      <Animated.View style={[styles.hero, { opacity, transform: [{ scale }] }]}>
        <Animated.View style={[styles.badge, { transform: [{ scale: checkScale }] }]}>
          <Feather name="check" size={28} color={colors.text} />
        </Animated.View>
        <Text style={styles.heading} accessibilityRole="header">
          You are approved
        </Text>
        <Text style={styles.subheading}>Welcome to Mayapur Bazaar</Text>
        <Text style={styles.name}>{displayName}</Text>
        <View style={styles.verifiedPill}>
          <Feather name="shield" size={12} color={colors.success} />
          <Text style={styles.verifiedText}>Verified delivery partner</Text>
        </View>
        <Text style={styles.message}>
          Your application has been approved. You can check in at your store and start deliveries
        </Text>
      </Animated.View>

      <View style={styles.footer}>
        <ActionButton
          label="Start duty check-in"
          onPress={onStartJourney}
          accessibilityLabel="Start duty check-in"
          testID="approval-start-journey"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: space.lg,
    justifyContent: 'space-between',
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  hero: {
    alignItems: 'center',
    gap: space.md,
    paddingTop: space.xxl,
  },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  heading: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
    textAlign: 'center',
  },
  subheading: {
    fontFamily: fonts.medium,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  name: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
    textAlign: 'center',
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.onlineWash,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radii.xs,
    borderWidth: 1,
    borderColor: '#C8E8DA',
  },
  verifiedText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.success,
  },
  message: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 340,
    marginTop: space.xs,
  },
  footer: {
    gap: space.md,
  },
});
