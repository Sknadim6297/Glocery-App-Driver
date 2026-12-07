import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { isLiveApiDataMode } from '@/api/mode';
import {
  isCompletePickupBoxCode,
  isPickupVerifiedPreview,
  normalizePickupBoxCodeInput,
  qrVerifyFailureMessage,
  resolveDeliveryPickupBoxNumber,
  resolveDeliveryPickupQrPayload,
  resolveDeliveryPickupTableLabel,
} from '@/orders/mockDeliveryServices';
import { deliveryActiveHref } from '@/orders/runningOrderNav';
import { useScopedRunningDelivery } from '@/orders/useScopedRunningDelivery';

const SCAN_COOLDOWN_MS = 1600;

type VerifyMode = 'qr' | 'code';

function goBackToActive(orderId?: string | null) {
  if (router.canGoBack()) router.back();
  else if (orderId) router.replace(deliveryActiveHref(orderId));
  else router.replace('/delivery/active');
}

/**
 * Store pickup verification — order-specific QR scan or 4-digit pickup code.
 * Local preview match only — not production-secure.
 */
export default function PickupScanScreen() {
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer } = useDriverDrawer();
  const liveApiMode = isLiveApiDataMode();
  const { busyOrderId, transitionLock, verifyBagPreview, releaseBusy } = useDemoOrders();
  const {
    delivery: activeDelivery,
    orderId,
    explicitOrderId,
    staleExplicitId,
  } = useScopedRunningDelivery();
  const [permission, requestPermission] = useCameraPermissions();
  const [mode, setMode] = useState<VerifyMode>('qr');
  const [manualCode, setManualCode] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [scanLocked, setScanLocked] = useState(false);
  const cooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const locked = transitionLock || busyOrderId != null || scanLocked;
  const canScanHere =
    activeDelivery != null &&
    (activeDelivery.stage === 'arrived_pickup' || activeDelivery.stage === 'accepted');
  const verified = activeDelivery ? isPickupVerifiedPreview(activeDelivery) : false;
  const boxNumber = activeDelivery ? resolveDeliveryPickupBoxNumber(activeDelivery) : '';
  const tableLabel = activeDelivery ? resolveDeliveryPickupTableLabel(activeDelivery) : '';
  const demoQr = activeDelivery ? resolveDeliveryPickupQrPayload(activeDelivery) : '';
  const manualReady = isCompletePickupBoxCode(manualCode);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOpen) {
        closeDrawer();
        return true;
      }
      goBackToActive(orderId);
      return true;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer, orderId]);

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearTimeout(cooldownRef.current);
    };
  }, []);

  const applyVerifyCode = useCallback(
    (code: string, successLabel: string) => {
      void (async () => {
        if (!activeDelivery || locked || !canScanHere || verified) return;
        const result = await Promise.resolve(verifyBagPreview(activeDelivery.id, code));
        if (!result.ok) {
          setFeedback({
            tone: 'err',
            text:
              result.reason === 'api_failed'
                ? result.message ?? 'Pickup verification was rejected by the server.'
                : qrVerifyFailureMessage(result.reason),
          });
          return;
        }
        releaseBusy();
        setFeedback({
          tone: 'ok',
          text: successLabel,
        });
      })();
    },
    [activeDelivery, locked, canScanHere, verified, verifyBagPreview, releaseBusy],
  );

  const onBarcodeScanned = useCallback(
    (scan: BarcodeScanningResult) => {
      if (locked || verified || !canScanHere || mode !== 'qr') return;
      const payload = scan.data?.trim();
      if (!payload) return;

      setScanLocked(true);
      applyVerifyCode(payload, 'Pickup QR verified. Return to confirm pickup.');
      if (cooldownRef.current) clearTimeout(cooldownRef.current);
      cooldownRef.current = setTimeout(() => setScanLocked(false), SCAN_COOLDOWN_MS);
    },
    [locked, verified, canScanHere, mode, applyVerifyCode],
  );

  const onSimulateQr = useCallback(() => {
    if (liveApiMode || locked || verified || !canScanHere || !demoQr) return;
    setScanLocked(true);
    applyVerifyCode(demoQr, 'Pickup QR verified. Return to confirm pickup.');
    if (cooldownRef.current) clearTimeout(cooldownRef.current);
    cooldownRef.current = setTimeout(() => setScanLocked(false), SCAN_COOLDOWN_MS);
  }, [liveApiMode, locked, verified, canScanHere, demoQr, applyVerifyCode]);

  const onSubmitManualCode = useCallback(() => {
    if (locked || verified || !canScanHere) return;
    const digits = normalizePickupBoxCodeInput(manualCode);
    if (!isCompletePickupBoxCode(digits)) {
      setFeedback({ tone: 'err', text: qrVerifyFailureMessage('incomplete_code') });
      return;
    }
    applyVerifyCode(digits, 'Pickup code verified. Return to confirm pickup.');
  }, [locked, verified, canScanHere, manualCode, applyVerifyCode]);

  if (staleExplicitId || !activeDelivery || !canScanHere) {
    const staleHref = explicitOrderId ?? orderId;
    return <Redirect href={staleHref ? deliveryActiveHref(staleHref) : '/delivery/active'} />;
  }

  const cameraReady = permission?.granted === true;
  const permissionDenied = permission != null && !permission.granted && !permission.canAskAgain;

  return (
    <DriverScreenLayout
      title="Verify Pickup"
      subtitle={`Order #${activeDelivery.id}`}
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to order details"
          onPress={() => goBackToActive(activeDelivery.id)}
          style={({ pressed }) => [styles.headerBack, pressed && styles.pressed]}
          testID="pickup-scan-header-back">
          <MaterialCommunityIcons name="arrow-left" size={22} color={colors.ink} />
        </Pressable>
      }>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl },
        ]}
        testID="pickup-scan-screen">
        <View style={styles.boxCard} testID="pickup-scan-box-card">
          <Text style={styles.boxEyebrow}>{tableLabel}</Text>
          {!verified ? (
            <>
              <Text style={styles.boxNumber} testID="pickup-scan-box-number">
                {boxNumber || '————'}
              </Text>
              <Text style={styles.boxHint}>
                Find this box at the store pickup table. Scan the order QR or enter the 4-digit
                pickup code.
              </Text>
            </>
          ) : null}
          <View
            style={[styles.statusChip, verified ? styles.statusChipOk : styles.statusChipWait]}
            testID="pickup-scan-status">
            <Text style={[styles.statusChipText, verified && styles.statusChipTextOk]}>
              {verified ? 'Pickup verified' : 'Verification required'}
            </Text>
          </View>
        </View>

        {verified ? (
          <>
            <View style={styles.cameraPlaceholder} testID="pickup-scan-done">
              <MaterialCommunityIcons
                name="check-circle-outline"
                size={28}
                color={colors.success}
              />
              <Text style={styles.cameraPlaceholderTitle}>Ready to confirm</Text>
              <Text style={styles.cameraPlaceholderText}>
                Return to Active Delivery and confirm pickup.
              </Text>
            </View>
            <ActionButton
              label="Continue to confirm pickup"
              variant="primary"
              onPress={() => router.replace(deliveryActiveHref(activeDelivery.id))}
              testID="pickup-scan-continue"
            />
          </>
        ) : (
          <>
            <View style={styles.modeRow} testID="pickup-verify-mode">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: mode === 'qr' }}
                onPress={() => {
                  setMode('qr');
                  setFeedback(null);
                }}
                style={[styles.modeChip, mode === 'qr' && styles.modeChipOn]}
                testID="pickup-mode-qr">
                <Text style={[styles.modeChipText, mode === 'qr' && styles.modeChipTextOn]}>
                  Scan QR
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: mode === 'code' }}
                onPress={() => {
                  setMode('code');
                  setFeedback(null);
                }}
                style={[styles.modeChip, mode === 'code' && styles.modeChipOn]}
                testID="pickup-mode-code">
                <Text style={[styles.modeChipText, mode === 'code' && styles.modeChipTextOn]}>
                  Enter Code
                </Text>
              </Pressable>
            </View>

            {mode === 'qr' ? (
              <View style={styles.cameraCard}>
                {!permission ? (
                  <View style={styles.cameraPlaceholder}>
                    <Text style={styles.cameraPlaceholderText}>Checking camera permission…</Text>
                  </View>
                ) : !cameraReady ? (
                  <View style={styles.cameraPlaceholder} testID="pickup-scan-permission">
                    <MaterialCommunityIcons
                      name="camera-off-outline"
                      size={28}
                      color={colors.primaryInk}
                    />
                    <Text style={styles.cameraPlaceholderTitle}>Camera access needed</Text>
                    <Text style={styles.cameraPlaceholderText}>
                      Allow camera permission to scan the order pickup QR at the store.
                    </Text>
                    {permissionDenied ? (
                      <ActionButton
                        label="Open settings"
                        variant="primary"
                        onPress={() => void Linking.openSettings()}
                        testID="pickup-scan-open-settings"
                        style={styles.permissionBtn}
                      />
                    ) : (
                      <ActionButton
                        label="Allow camera"
                        variant="primary"
                        onPress={() => void requestPermission()}
                        testID="pickup-scan-request-permission"
                        style={styles.permissionBtn}
                      />
                    )}
                  </View>
                ) : (
                  <View style={styles.cameraWrap} testID="pickup-scan-camera">
                    <CameraView
                      style={StyleSheet.absoluteFill}
                      facing="back"
                      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                      onBarcodeScanned={scanLocked ? undefined : onBarcodeScanned}
                    />
                    <View style={styles.viewfinder} pointerEvents="none">
                      <View style={[styles.corner, styles.cornerTL]} />
                      <View style={[styles.corner, styles.cornerTR]} />
                      <View style={[styles.corner, styles.cornerBL]} />
                      <View style={[styles.corner, styles.cornerBR]} />
                    </View>
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.manualCard} testID="pickup-manual-code">
                <Text style={styles.manualLabel}>4-digit pickup code</Text>
                <TextInput
                  value={manualCode}
                  onChangeText={(text) => {
                    setManualCode(normalizePickupBoxCodeInput(text));
                    setFeedback(null);
                  }}
                  keyboardType="number-pad"
                  maxLength={4}
                  placeholder="••••"
                  placeholderTextColor={colors.textSecondary}
                  style={styles.manualInput}
                  accessibilityLabel="Pickup code"
                  testID="pickup-manual-input"
                />
                <ActionButton
                  label="Verify pickup code"
                  variant="primary"
                  disabled={locked || !manualReady}
                  onPress={onSubmitManualCode}
                  testID="pickup-manual-submit"
                />
              </View>
            )}

            {feedback ? (
              <View
                style={[
                  styles.feedback,
                  feedback.tone === 'ok' ? styles.feedbackOk : styles.feedbackErr,
                ]}
                testID="pickup-scan-feedback">
                <Text
                  style={[
                    styles.feedbackText,
                    feedback.tone === 'ok' ? styles.feedbackTextOk : styles.feedbackTextErr,
                  ]}>
                  {feedback.text}
                </Text>
              </View>
            ) : null}

            {mode === 'qr' && demoQr && !liveApiMode ? (
              <View style={styles.demoBox} testID="pickup-scan-demo-tools">
                <Text style={styles.demoTitle}>Preview tools</Text>
                <Text style={styles.demoBody}>
                  Development only — simulate this order’s pickup QR if you cannot print a sticker.
                </Text>
                <ActionButton
                  label="Simulate order QR"
                  variant="secondary"
                  disabled={locked}
                  onPress={onSimulateQr}
                  testID="pickup-scan-simulate-qr"
                />
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to order details"
              onPress={() => goBackToActive(activeDelivery.id)}
              style={({ pressed }) => [styles.backLink, pressed && styles.pressed]}
              testID="pickup-scan-back-link">
              <Text style={styles.backLinkText}>Back to order details</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  headerBack: {
    width: control.icon,
    height: control.icon,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
  },
  boxCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    alignItems: 'center',
  },
  boxEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  boxNumber: {
    fontFamily: fonts.bold,
    fontSize: typeScale.display.size,
    lineHeight: typeScale.display.line,
    letterSpacing: 4,
    color: colors.text,
  },
  boxHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  statusChip: {
    marginTop: space.xs,
    borderRadius: radii.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  statusChipWait: {
    backgroundColor: colors.softBackground,
  },
  statusChipOk: {
    backgroundColor: colors.onlineWash,
  },
  statusChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.pending,
  },
  statusChipTextOk: {
    color: colors.success,
  },
  modeRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  modeChip: {
    flex: 1,
    minHeight: control.touch,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeChipOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  modeChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.textSecondary,
  },
  modeChipTextOn: {
    color: colors.text,
  },
  cameraCard: {
    borderRadius: radii.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.ink,
    minHeight: 260,
  },
  cameraWrap: {
    height: 260,
    position: 'relative' as const,
  },
  cameraPlaceholder: {
    minHeight: 260,
    padding: space.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    backgroundColor: colors.softBackground,
  },
  cameraPlaceholderTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
    textAlign: 'center',
  },
  cameraPlaceholderText: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  permissionBtn: {
    marginTop: space.sm,
    alignSelf: 'stretch',
  },
  viewfinder: {
    ...StyleSheet.absoluteFill,
    margin: 48,
  },
  corner: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderColor: colors.primary,
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
  manualCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
  },
  manualLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  manualInput: {
    minHeight: control.input,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: space.md,
    fontFamily: fonts.bold,
    fontSize: typeScale.display.size,
    letterSpacing: 6,
    textAlign: 'center',
    color: colors.text,
  },
  manualHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  feedback: {
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  feedbackOk: {
    backgroundColor: colors.onlineWash,
  },
  feedbackErr: {
    backgroundColor: '#FCE8EA',
  },
  feedbackText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
  },
  feedbackTextOk: {
    color: colors.onlineTitle,
  },
  feedbackTextErr: {
    color: colors.danger,
  },
  demoBox: {
    backgroundColor: colors.softBackground,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.sm,
  },
  demoTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  demoBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  backLink: {
    alignItems: 'center',
    paddingVertical: space.md,
  },
  backLinkText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.primaryInk,
  },
  pressed: {
    opacity: 0.88,
  },
});
