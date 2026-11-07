import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProofPhotoConfirmModal } from '@/components/driver/ProofPhotoConfirmModal';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { ActionButton } from '@/components/ui/ActionButton';
import { MAX_PROOF_PHOTOS, MIN_PROOF_PHOTOS } from '@/constants/dashboardDemo';
import { colors, control, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import {
  canConfirmProofPhotos,
  canOpenProofOfDelivery,
  listProofPhotos,
} from '@/orders/mockDeliveryServices';
import { deliveryActiveHref } from '@/orders/runningOrderNav';
import { useScopedRunningDelivery } from '@/orders/useScopedRunningDelivery';

const CAPTURE_COOLDOWN_MS = 1400;

function goBackToActive(orderId?: string | null) {
  if (router.canGoBack()) router.back();
  else if (orderId) router.replace(deliveryActiveHref(orderId));
  else router.replace('/delivery/active');
}

/**
 * Proof of Delivery — capture 1–3 local camera photos for the active order.
 * Photos are temporary device URIs only; not gallery-saved and not uploaded.
 */
export default function ProofOfDeliveryScreen() {
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer } = useDriverDrawer();
  const {
    busyOrderId,
    transitionLock,
    addProofPhoto,
    removeProofPhoto,
    replaceProofPhoto,
    confirmProofPhotos,
    releaseBusy,
  } = useDemoOrders();
  const {
    delivery: activeDelivery,
    orderId,
    explicitOrderId,
    staleExplicitId,
  } = useScopedRunningDelivery();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [retakeId, setRetakeId] = useState<string | null>(null);
  const [hint, setHint] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const cooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const canReviewHere = activeDelivery != null && canOpenProofOfDelivery(activeDelivery);
  const locked = transitionLock || busyOrderId != null || capturing;
  const photos = activeDelivery ? listProofPhotos(activeDelivery) : [];
  const atMax = photos.length >= MAX_PROOF_PHOTOS;
  const canContinue = activeDelivery ? canConfirmProofPhotos(activeDelivery) : false;
  const cameraReady = permission?.granted === true;
  const permissionDenied = permission != null && !permission.granted && !permission.canAskAgain;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOpen) {
        closeDrawer();
        return true;
      }
      if (confirmOpen) {
        setConfirmOpen(false);
        return true;
      }
      goBackToActive(orderId);
      return true;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer, confirmOpen, orderId]);

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearTimeout(cooldownRef.current);
    };
  }, []);

  const armCooldown = useCallback(() => {
    if (cooldownRef.current) clearTimeout(cooldownRef.current);
    cooldownRef.current = setTimeout(() => setCapturing(false), CAPTURE_COOLDOWN_MS);
  }, []);

  const onCapture = useCallback(async () => {
    if (!activeDelivery || locked || !canReviewHere) return;
    if (!retakeId && atMax) {
      setHint({ tone: 'err', text: `Maximum ${MAX_PROOF_PHOTOS} photos for this order.` });
      return;
    }
    if (!cameraReady || !cameraRef.current) {
      setHint({ tone: 'err', text: 'Camera is not ready. Check permission and try again.' });
      return;
    }

    setCapturing(true);
    setHint(null);
    try {
      const picture = await cameraRef.current.takePictureAsync({
        quality: 0.7,
        shutterSound: false,
        // Keep capture local — do not request gallery persistence.
        exif: false,
        base64: false,
      });
      const uri = picture?.uri?.trim();
      if (!uri) {
        setHint({ tone: 'err', text: 'Capture failed. No photo was saved.' });
        return;
      }

      const result = retakeId
        ? replaceProofPhoto(activeDelivery.id, retakeId, uri)
        : addProofPhoto(activeDelivery.id, uri);

      if (!result.ok) {
        const message =
          result.reason === 'max_photos'
            ? `Maximum ${MAX_PROOF_PHOTOS} photos for this order.`
            : result.reason === 'piece_review_required'
              ? 'Finish piece review before adding proof photos.'
              : result.reason === 'payment_required'
                ? 'Confirm customer payment before adding proof photos.'
                : 'Could not save that photo for this order.';
        setHint({ tone: 'err', text: message });
        return;
      }
      releaseBusy();
      setRetakeId(null);
      setHint({
        tone: 'ok',
        text: retakeId
          ? 'Photo replaced. Local preview only — not server-verified.'
          : 'Photo added. Local preview only — not server-verified.',
      });
    } catch {
      setHint({ tone: 'err', text: 'Camera capture failed. Try again.' });
    } finally {
      armCooldown();
    }
  }, [
    activeDelivery,
    locked,
    canReviewHere,
    retakeId,
    atMax,
    cameraReady,
    replaceProofPhoto,
    addProofPhoto,
    releaseBusy,
    armCooldown,
  ]);

  const onRemove = useCallback(
    (photoId: string) => {
      if (!activeDelivery || locked) return;
      const result = removeProofPhoto(activeDelivery.id, photoId);
      if (!result.ok) {
        setHint({ tone: 'err', text: 'Could not remove that photo.' });
        return;
      }
      releaseBusy();
      if (retakeId === photoId) setRetakeId(null);
      setHint({ tone: 'ok', text: 'Photo removed.' });
    },
    [activeDelivery, locked, removeProofPhoto, releaseBusy, retakeId],
  );

  const onContinue = useCallback(() => {
    if (!activeDelivery || locked || !canContinue) return;
    setConfirmOpen(true);
  }, [activeDelivery, locked, canContinue]);

  const onConfirm = useCallback(() => {
    if (!activeDelivery || locked) return;
    const result = confirmProofPhotos(activeDelivery.id);
    setConfirmOpen(false);
    if (!result.ok) {
      setHint({
        tone: 'err',
        text:
          result.reason === 'min_photos'
            ? `Add at least ${MIN_PROOF_PHOTOS} photo before confirming.`
            : 'Could not confirm proof photos.',
      });
      return;
    }
    releaseBusy();
    goBackToActive(activeDelivery.id);
  }, [activeDelivery, locked, confirmProofPhotos, releaseBusy]);

  if (staleExplicitId || !activeDelivery) {
    const staleHref = explicitOrderId ?? orderId;
    return <Redirect href={staleHref ? deliveryActiveHref(staleHref) : '/delivery/active'} />;
  }
  if (!canReviewHere) {
    return <Redirect href={deliveryActiveHref(activeDelivery.id)} />;
  }

  const footerPad = Math.max(insets.bottom, space.md) + space.sm;
  const counterLabel = `${photos.length}/${MAX_PROOF_PHOTOS}`;
  const showCamera = cameraReady && (Boolean(retakeId) || !atMax);

  return (
    <DriverScreenLayout
      title="Proof of Delivery"
      subtitle={`Order #${activeDelivery.id}`}
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to active delivery"
          onPress={() => goBackToActive(activeDelivery.id)}
          style={({ pressed }) => [styles.headerBack, pressed && styles.pressed]}
          testID="proof-header-back">
          <MaterialCommunityIcons name="arrow-left" size={22} color={colors.ink} />
        </Pressable>
      }>
      <View style={styles.root} testID="proof-of-delivery-screen">
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled">
          <View style={styles.summary} testID="proof-counter">
            <Text style={styles.counterValue}>{counterLabel}</Text>
            <Text style={styles.summaryBody}>
              Capture {MIN_PROOF_PHOTOS}–{MAX_PROOF_PHOTOS} clear photos of the delivered order.
              Photos stay on this device as local preview data — not server-verified evidence.
            </Text>
          </View>

          <View style={styles.cameraCard}>
            {!permission ? (
              <View style={styles.cameraPlaceholder}>
                <Text style={styles.cameraPlaceholderText}>Checking camera permission…</Text>
              </View>
            ) : !cameraReady ? (
              <View style={styles.cameraPlaceholder} testID="proof-permission">
                <MaterialCommunityIcons
                  name="camera-off-outline"
                  size={28}
                  color={colors.primaryInk}
                />
                <Text style={styles.cameraPlaceholderTitle}>Camera access needed</Text>
                <Text style={styles.cameraPlaceholderText}>
                  Allow camera permission to capture delivery proof photos at the customer door.
                </Text>
                {permissionDenied ? (
                  <ActionButton
                    label="Open settings"
                    variant="primary"
                    onPress={() => void Linking.openSettings()}
                    testID="proof-open-settings"
                    style={styles.permissionBtn}
                  />
                ) : (
                  <ActionButton
                    label="Allow camera"
                    variant="primary"
                    onPress={() => void requestPermission()}
                    testID="proof-request-permission"
                    style={styles.permissionBtn}
                  />
                )}
              </View>
            ) : showCamera ? (
              <View style={styles.cameraWrap} testID="proof-camera">
                <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
                {retakeId ? (
                  <View style={styles.retakeBanner} pointerEvents="none">
                    <Text style={styles.retakeBannerText}>Retake mode — capture replaces that photo</Text>
                  </View>
                ) : null}
              </View>
            ) : (
              <View style={styles.cameraPlaceholder} testID="proof-camera-full">
                <MaterialCommunityIcons name="check-circle-outline" size={28} color={colors.success} />
                <Text style={styles.cameraPlaceholderTitle}>Photo limit reached</Text>
                <Text style={styles.cameraPlaceholderText}>
                  Remove a photo or retake one to capture again.
                </Text>
              </View>
            )}
          </View>

          {hint ? (
            <View
              style={[styles.hint, hint.tone === 'ok' ? styles.hintOk : styles.hintErr]}
              testID="proof-hint">
              <Text style={[styles.hintText, hint.tone === 'ok' ? styles.hintTextOk : styles.hintTextErr]}>
                {hint.text}
              </Text>
            </View>
          ) : null}

          <View style={styles.captureRow}>
            <ActionButton
              label={retakeId ? 'Retake photo' : 'Capture photo'}
              variant="primary"
              disabled={locked || !cameraReady || (!retakeId && atMax)}
              loading={capturing}
              onPress={() => void onCapture()}
              accessibilityLabel={retakeId ? 'Retake selected photo' : 'Capture proof photo'}
              testID="proof-capture"
              style={styles.captureBtn}
            />
            {retakeId ? (
              <ActionButton
                label="Cancel retake"
                variant="ghost"
                disabled={locked}
                onPress={() => setRetakeId(null)}
                testID="proof-cancel-retake"
              />
            ) : null}
          </View>

          <View style={styles.previewSection} testID="proof-preview-list">
            <Text style={styles.sectionTitle}>Captured photos</Text>
            {photos.length === 0 ? (
              <Text style={styles.emptyPreview}>No photos yet. Capture at least one to continue.</Text>
            ) : (
              <View style={styles.previewGrid}>
                {photos.map((photo, index) => (
                  <View key={photo.id} style={styles.previewCard} testID={`proof-preview-${photo.id}`}>
                    <Image source={{ uri: photo.uri }} style={styles.previewImage} />
                    <Text style={styles.previewIndex}>Photo {index + 1}</Text>
                    <View style={styles.previewActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Retake photo ${index + 1}`}
                        disabled={locked}
                        onPress={() => setRetakeId(photo.id)}
                        style={({ pressed }) => [
                          styles.miniBtn,
                          styles.miniBtnGhost,
                          pressed && styles.pressed,
                        ]}
                        testID={`proof-retake-${photo.id}`}>
                        <Text style={styles.miniBtnGhostText}>Retake</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove photo ${index + 1}`}
                        disabled={locked}
                        onPress={() => onRemove(photo.id)}
                        style={({ pressed }) => [
                          styles.miniBtn,
                          styles.miniBtnDanger,
                          pressed && styles.pressed,
                        ]}
                        testID={`proof-remove-${photo.id}`}>
                        <Text style={styles.miniBtnDangerText}>Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerPad }]} testID="proof-footer">
          <ActionButton
            label="Continue"
            variant="primary"
            disabled={locked || !canContinue}
            onPress={onContinue}
            accessibilityLabel="Continue to confirm proof photos"
            testID="proof-continue"
          />
        </View>
      </View>

      <ProofPhotoConfirmModal
        visible={confirmOpen}
        orderId={activeDelivery.id}
        photoCount={photos.length}
        busy={locked}
        onGoBack={() => setConfirmOpen(false)}
        onConfirm={onConfirm}
      />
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
  root: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scroll: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.xxl,
    gap: space.md,
  },
  summary: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.soft,
  },
  counterValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
  },
  summaryBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  cameraCard: {
    borderRadius: radii.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.ink,
    minHeight: 280,
  },
  cameraWrap: {
    height: 280,
    position: 'relative',
  },
  cameraPlaceholder: {
    minHeight: 280,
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
  retakeBanner: {
    position: 'absolute',
    left: space.md,
    right: space.md,
    top: space.md,
    backgroundColor: 'rgba(11, 18, 32, 0.72)',
    borderRadius: radii.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  retakeBannerText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.white,
    textAlign: 'center',
  },
  hint: {
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  hintOk: {
    backgroundColor: colors.onlineWash,
  },
  hintErr: {
    backgroundColor: '#FCE8EA',
  },
  hintText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
  },
  hintTextOk: {
    color: colors.onlineTitle,
  },
  hintTextErr: {
    color: colors.danger,
  },
  captureRow: {
    gap: space.sm,
  },
  captureBtn: {
    alignSelf: 'stretch',
  },
  previewSection: {
    gap: space.sm,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  emptyPreview: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  previewGrid: {
    gap: space.sm,
  },
  previewCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.md,
    gap: space.sm,
  },
  previewImage: {
    width: '100%',
    height: 160,
    borderRadius: radii.xs,
    backgroundColor: colors.softBackground,
  },
  previewIndex: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  previewActions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  miniBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBtnGhost: {
    backgroundColor: colors.softBackground,
  },
  miniBtnGhostText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.text,
  },
  miniBtnDanger: {
    backgroundColor: '#FCE8EA',
  },
  miniBtnDangerText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.danger,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.surface,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
  pressed: {
    opacity: 0.88,
  },
});
