import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { CameraView, useCameraPermissions, type FlashMode } from 'expo-camera';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  type AppStateStatus,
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
import { ActionButton } from '@/components/ui/ActionButton';
import { MAX_PROOF_PHOTOS, MIN_PROOF_PHOTOS } from '@/constants/dashboardDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import {
  canConfirmProofPhotos,
  canOpenProofOfDelivery,
  listProofPhotos,
} from '@/orders/mockDeliveryServices';
import {
  deliveryActiveHref,
  deliveryFinalReviewHref,
} from '@/orders/runningOrderNav';
import { useScopedRunningDelivery } from '@/orders/useScopedRunningDelivery';

const CAPTURE_COOLDOWN_MS = 900;

type ViewMode = 'camera' | 'review';

function goBackToActive(orderId?: string | null) {
  if (router.canGoBack()) router.back();
  else if (orderId) router.replace(deliveryActiveHref(orderId));
  else router.replace('/delivery/active');
}

/**
 * Proof of Delivery — continuous in-app camera session (1–3 photos).
 * Camera stays open after each capture. Photos are local URIs only.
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
  const [viewMode, setViewMode] = useState<ViewMode>('camera');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [retakeId, setRetakeId] = useState<string | null>(null);
  const [flash, setFlash] = useState<FlashMode>('off');
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [hint, setHint] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const cooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const canReviewHere = activeDelivery != null && canOpenProofOfDelivery(activeDelivery);
  const locked = transitionLock || busyOrderId != null || capturing;
  const photos = activeDelivery ? listProofPhotos(activeDelivery) : [];
  const atMax = photos.length >= MAX_PROOF_PHOTOS;
  const canContinue = activeDelivery ? canConfirmProofPhotos(activeDelivery) : false;
  const cameraReady = permission?.granted === true;
  const permissionDenied = permission != null && !permission.granted && !permission.canAskAgain;
  const cameraMounted =
    viewMode === 'camera' && cameraReady && appActive && (Boolean(retakeId) || !atMax);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (cooldownRef.current) clearTimeout(cooldownRef.current);
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      setAppActive(next === 'active');
    });
    return () => sub.remove();
  }, []);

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
      if (viewMode === 'camera' && photos.length > 0) {
        setRetakeId(null);
        setViewMode('review');
        return true;
      }
      goBackToActive(orderId);
      return true;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer, confirmOpen, viewMode, photos.length, orderId]);

  const armCooldown = useCallback(() => {
    if (cooldownRef.current) clearTimeout(cooldownRef.current);
    cooldownRef.current = setTimeout(() => {
      if (mountedRef.current) setCapturing(false);
    }, CAPTURE_COOLDOWN_MS);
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
        quality: 0.65,
        shutterSound: false,
        exif: false,
        base64: false,
        skipProcessing: true,
      });
      if (!mountedRef.current) return;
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
      // Keep camera session open for more angles unless max reached.
      const nextCount = listProofPhotos(result.next.runningById[activeDelivery.id]!).length;
      if (nextCount >= MAX_PROOF_PHOTOS) {
        setHint({ tone: 'ok', text: `${MAX_PROOF_PHOTOS} / ${MAX_PROOF_PHOTOS} photos captured.` });
      }
    } catch {
      if (mountedRef.current) {
        setHint({ tone: 'err', text: 'Camera capture failed. Try again.' });
      }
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
      setHint(null);
    },
    [activeDelivery, locked, removeProofPhoto, releaseBusy, retakeId],
  );

  const onDoneCamera = useCallback(() => {
    if (photos.length < MIN_PROOF_PHOTOS) {
      setHint({
        tone: 'err',
        text: `Capture at least ${MIN_PROOF_PHOTOS} photo before continuing.`,
      });
      return;
    }
    setRetakeId(null);
    setViewMode('review');
  }, [photos.length]);

  const onContinueConfirm = useCallback(() => {
    if (!activeDelivery || locked || !canContinue) return;
    setConfirmOpen(true);
  }, [activeDelivery, locked, canContinue]);

  const onConfirm = useCallback(() => {
    void (async () => {
      if (!activeDelivery || locked) return;
      const result = await Promise.resolve(confirmProofPhotos(activeDelivery.id));
      setConfirmOpen(false);
      if (!result.ok) {
        setHint({
          tone: 'err',
          text:
            result.reason === 'min_photos'
              ? `Add at least ${MIN_PROOF_PHOTOS} photo before confirming.`
              : result.reason === 'api_failed'
                ? result.message ?? 'Server rejected proof upload.'
                : 'Could not confirm proof photos.',
        });
        return;
      }
      releaseBusy();
      router.replace(deliveryFinalReviewHref(activeDelivery.id));
    })();
  }, [activeDelivery, locked, confirmProofPhotos, releaseBusy]);

  if (staleExplicitId || !activeDelivery) {
    const staleHref = explicitOrderId ?? orderId;
    return <Redirect href={staleHref ? deliveryActiveHref(staleHref) : '/delivery/active'} />;
  }
  if (!canReviewHere) {
    return <Redirect href={deliveryActiveHref(activeDelivery.id)} />;
  }

  const counterLabel = `${photos.length} / ${MAX_PROOF_PHOTOS}`;
  const topPad = Math.max(insets.top, space.md);
  const bottomPad = Math.max(insets.bottom, space.md);

  if (viewMode === 'camera') {
    return (
      <View style={styles.cameraRoot} testID="proof-of-delivery-screen">
        <View style={[styles.cameraTopBar, { paddingTop: topPad }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => {
              if (photos.length > 0) {
                setRetakeId(null);
                setViewMode('review');
              } else {
                goBackToActive(activeDelivery.id);
              }
            }}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            testID="proof-header-back">
            <MaterialCommunityIcons name="arrow-left" size={22} color={colors.white} />
          </Pressable>
          <View style={styles.cameraTitleBlock}>
            <Text style={styles.cameraTitle}>Product Photos</Text>
            <Text style={styles.cameraSubtitle} numberOfLines={1}>
              Order #{activeDelivery.id}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={flash === 'off' ? 'Turn flash on' : 'Turn flash off'}
            onPress={() => setFlash((prev) => (prev === 'off' ? 'on' : 'off'))}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            testID="proof-flash-toggle">
            <MaterialCommunityIcons
              name={flash === 'off' ? 'flash-off' : 'flash'}
              size={22}
              color={colors.primary}
            />
          </Pressable>
        </View>

        <View style={styles.previewStage}>
          {!permission ? (
            <View style={styles.permissionPanel}>
              <Text style={styles.permissionBody}>Checking camera permission…</Text>
            </View>
          ) : !cameraReady ? (
            <View style={styles.permissionPanel} testID="proof-permission">
              <MaterialCommunityIcons name="camera-off-outline" size={36} color={colors.primary} />
              <Text style={styles.permissionTitle}>Camera access needed</Text>
              <Text style={styles.permissionBody}>
                Allow camera permission to capture product photos without leaving this screen.
              </Text>
              {permissionDenied ? (
                <ActionButton
                  label="Open settings"
                  variant="primary"
                  onPress={() => void Linking.openSettings()}
                  testID="proof-open-settings"
                />
              ) : (
                <ActionButton
                  label="Allow camera"
                  variant="primary"
                  onPress={() => void requestPermission()}
                  testID="proof-request-permission"
                />
              )}
            </View>
          ) : cameraMounted ? (
            <View style={styles.liveCamera} testID="proof-camera">
              <CameraView
                ref={cameraRef}
                style={StyleSheet.absoluteFill}
                facing="back"
                flash={flash}
                mode="picture"
                active={appActive}
              />
              <View style={styles.frameGuide} pointerEvents="none" />
              {retakeId ? (
                <View style={styles.retakeBanner} pointerEvents="none">
                  <Text style={styles.retakeBannerText}>Retake — next shot replaces that photo</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.permissionPanel} testID="proof-camera-full">
              <MaterialCommunityIcons name="check-circle-outline" size={36} color={colors.success} />
              <Text style={styles.permissionTitle}>Photo limit reached</Text>
              <Text style={styles.permissionBody}>
                {MAX_PROOF_PHOTOS} / {MAX_PROOF_PHOTOS} photos captured. Remove one or tap Done.
              </Text>
            </View>
          )}
        </View>

        {hint ? (
          <View
            style={[styles.hint, hint.tone === 'ok' ? styles.hintOk : styles.hintErr]}
            testID="proof-hint">
            <Text
              style={[styles.hintText, hint.tone === 'ok' ? styles.hintTextOk : styles.hintTextErr]}>
              {hint.text}
            </Text>
          </View>
        ) : null}

        <View style={[styles.cameraBottom, { paddingBottom: bottomPad }]}>
          <View style={styles.thumbRow} testID="proof-preview-list">
            {photos.length === 0 ? (
              <Text style={styles.thumbEmpty}>Capture front, side, and back angles</Text>
            ) : (
              photos.map((photo, index) => (
                <View key={photo.id} style={styles.thumbWrap} testID={`proof-preview-${photo.id}`}>
                  <Image source={{ uri: photo.uri }} style={styles.thumbImage} />
                  <Text style={styles.thumbIndex}>{index + 1}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove photo ${index + 1}`}
                    disabled={locked}
                    onPress={() => onRemove(photo.id)}
                    style={styles.thumbDelete}
                    testID={`proof-remove-${photo.id}`}>
                    <MaterialCommunityIcons name="close" size={14} color={colors.white} />
                  </Pressable>
                </View>
              ))
            )}
          </View>

          <View style={styles.shutterRow}>
            <Text style={styles.counter} testID="proof-counter">
              {counterLabel}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={retakeId ? 'Retake photo' : 'Capture photo'}
              disabled={locked || !cameraReady || (!retakeId && atMax)}
              onPress={() => void onCapture()}
              style={({ pressed }) => [
                styles.shutterOuter,
                (locked || !cameraReady || (!retakeId && atMax)) && styles.shutterDisabled,
                pressed && styles.pressed,
              ]}
              testID="proof-capture">
              <View style={[styles.shutterInner, capturing && styles.shutterBusy]} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Done capturing"
              disabled={locked || photos.length < MIN_PROOF_PHOTOS}
              onPress={onDoneCamera}
              style={({ pressed }) => [
                styles.doneChip,
                (locked || photos.length < MIN_PROOF_PHOTOS) && styles.doneChipDisabled,
                pressed && styles.pressed,
              ]}
              testID="proof-camera-done">
              <Text style={styles.doneChipText}>Done</Text>
            </Pressable>
          </View>
          {retakeId ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setRetakeId(null)}
              style={styles.cancelRetake}
              testID="proof-cancel-retake">
              <Text style={styles.cancelRetakeText}>Cancel retake</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  // Review phase — inspect photos, confirm proof (does not mark Delivered).
  return (
    <View style={[styles.reviewRoot, { paddingTop: topPad }]} testID="proof-of-delivery-screen">
      <View style={styles.reviewHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to camera"
          onPress={() => setViewMode('camera')}
          style={({ pressed }) => [styles.reviewIconBtn, pressed && styles.pressed]}
          testID="proof-header-back">
          <MaterialCommunityIcons name="arrow-left" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.reviewTitleBlock}>
          <Text style={styles.reviewTitle}>Product Photos</Text>
          <Text style={styles.reviewSubtitle}>Order #{activeDelivery.id}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add more photos"
          onPress={() => {
            setRetakeId(null);
            setViewMode('camera');
          }}
          style={({ pressed }) => [styles.reviewIconBtn, pressed && styles.pressed]}
          testID="proof-open-camera">
          <MaterialCommunityIcons name="camera-plus-outline" size={22} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.reviewScroll, { paddingBottom: bottomPad + 88 }]}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.reviewCounter} testID="proof-counter">
          {counterLabel}
        </Text>
        {hint ? (
          <View
            style={[styles.hint, hint.tone === 'ok' ? styles.hintOk : styles.hintErr]}
            testID="proof-hint">
            <Text
              style={[styles.hintText, hint.tone === 'ok' ? styles.hintTextOk : styles.hintTextErr]}>
              {hint.text}
            </Text>
          </View>
        ) : null}

        <View style={styles.reviewList} testID="proof-preview-list">
          {photos.map((photo, index) => (
            <View key={photo.id} style={styles.reviewCard} testID={`proof-preview-${photo.id}`}>
              <Image source={{ uri: photo.uri }} style={styles.reviewImage} />
              <View style={styles.reviewCardActions}>
                <Text style={styles.reviewCardLabel}>Photo {index + 1}</Text>
                <View style={styles.reviewCardBtns}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Retake photo ${index + 1}`}
                    disabled={locked}
                    onPress={() => {
                      setRetakeId(photo.id);
                      setViewMode('camera');
                    }}
                    style={({ pressed }) => [styles.miniBtn, pressed && styles.pressed]}
                    testID={`proof-retake-${photo.id}`}>
                    <Text style={styles.miniBtnText}>Retake</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove photo ${index + 1}`}
                    disabled={locked}
                    onPress={() => onRemove(photo.id)}
                    style={({ pressed }) => [styles.miniBtnDanger, pressed && styles.pressed]}
                    testID={`proof-remove-${photo.id}`}>
                    <Text style={styles.miniBtnDangerText}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={[styles.reviewFooter, { paddingBottom: bottomPad }]} testID="proof-footer">
        <ActionButton
          label="Continue"
          variant="primary"
          disabled={locked || !canContinue}
          onPress={onContinueConfirm}
          accessibilityLabel="Continue to confirm proof photos"
          testID="proof-continue"
        />
      </View>

      <ProofPhotoConfirmModal
        visible={confirmOpen}
        orderId={activeDelivery.id}
        photoCount={photos.length}
        busy={locked}
        onGoBack={() => setConfirmOpen(false)}
        onConfirm={onConfirm}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cameraRoot: {
    flex: 1,
    backgroundColor: colors.ink,
  },
  cameraTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingBottom: space.sm,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  cameraTitleBlock: {
    flex: 1,
    alignItems: 'center',
  },
  cameraTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    color: colors.white,
  },
  cameraSubtitle: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: 'rgba(255,255,255,0.72)',
  },
  previewStage: {
    flex: 1,
    marginHorizontal: space.md,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  liveCamera: {
    flex: 1,
  },
  frameGuide: {
    ...StyleSheet.absoluteFill,
    margin: space.xxl,
    borderWidth: 1.5,
    borderColor: 'rgba(255,214,51,0.55)',
    borderRadius: radii.sm,
  },
  retakeBanner: {
    position: 'absolute' as const,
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
    color: colors.white,
    textAlign: 'center',
  },
  permissionPanel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.xl,
    backgroundColor: colors.cream,
  },
  permissionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    color: colors.ink,
    textAlign: 'center',
  },
  permissionBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: space.sm,
  },
  hint: {
    marginHorizontal: space.md,
    marginTop: space.sm,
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
  },
  hintTextOk: {
    color: colors.onlineTitle,
  },
  hintTextErr: {
    color: colors.danger,
  },
  cameraBottom: {
    paddingHorizontal: space.md,
    paddingTop: space.md,
    gap: space.md,
  },
  thumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 64,
  },
  thumbEmpty: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
  },
  thumbWrap: {
    width: 56,
    height: 56,
    borderRadius: radii.xs,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.primary,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.softBackground,
  },
  thumbIndex: {
    position: 'absolute' as const,
    left: 4,
    bottom: 2,
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.white,
  },
  thumbDelete: {
    position: 'absolute' as const,
    top: 2,
    right: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: 'rgba(11,18,32,0.7)',
  },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  counter: {
    width: 72,
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    color: colors.primary,
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primary,
  },
  shutterBusy: {
    opacity: 0.55,
  },
  shutterDisabled: {
    opacity: 0.4,
  },
  doneChip: {
    minWidth: 72,
    minHeight: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  doneChipDisabled: {
    opacity: 0.4,
  },
  doneChipText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  cancelRetake: {
    alignSelf: 'center',
    paddingVertical: space.xs,
  },
  cancelRetakeText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: 'rgba(255,255,255,0.8)',
  },
  reviewRoot: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingBottom: space.sm,
  },
  reviewIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
  },
  reviewTitleBlock: {
    flex: 1,
  },
  reviewTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    color: colors.ink,
  },
  reviewSubtitle: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  reviewScroll: {
    paddingHorizontal: space.lg,
    gap: space.md,
  },
  reviewCounter: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    color: colors.ink,
  },
  reviewList: {
    gap: space.md,
  },
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
    ...shadow.card,
  },
  reviewImage: {
    width: '100%',
    height: 200,
    backgroundColor: colors.softBackground,
  },
  reviewCardActions: {
    padding: space.md,
    gap: space.sm,
  },
  reviewCardLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  reviewCardBtns: {
    flexDirection: 'row',
    gap: space.sm,
  },
  miniBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
  },
  miniBtnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  miniBtnDanger: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FCE8EA',
  },
  miniBtnDangerText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.danger,
  },
  reviewFooter: {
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
