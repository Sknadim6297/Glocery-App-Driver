import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { registerDevicePushToken } from '@/api/auth/locationDevicesClient';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { useIncomingOrderAlert } from '@/context/IncomingOrderAlertContext';
import {
  isExpoGoRemotePushUnavailable,
  mapPushPlatform,
  parseIncomingOrderPushData,
  shouldRegisterPushToken,
} from '@/notifications/pushNotificationLogic';

const expoGoPushBlocked = isExpoGoRemotePushUnavailable({
  appOwnership: Constants.appOwnership,
  executionEnvironment: Constants.executionEnvironment,
});

if (!expoGoPushBlocked) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function resolveProjectId(): string | null {
  const easId = Constants.easConfig?.projectId;
  if (typeof easId === 'string' && easId.trim()) return easId.trim();
  const extraId = Constants.expoConfig?.extra?.eas?.projectId;
  if (typeof extraId === 'string' && extraId.trim()) return extraId.trim();
  return null;
}

/**
 * Registers a real Expo push token after auth (live mode).
 * Routes incoming-order notification taps/receipts to /orders/request.
 * No-ops in Expo Go (SDK 53+ Android throws on remote push APIs).
 * Never fabricates tokens or API Success.
 */
export function DriverPushController() {
  const { session, sessionReady } = useDemoSession();
  const { approvalStatus } = useDemoDuty();
  const { handleRemoteIncomingOrder } = useIncomingOrderAlert();
  const lastTokenRef = useRef<string | null>(null);
  const registeringRef = useRef(false);

  const liveAuth = isLiveDriverAuthEnabled();
  const canRegister =
    !expoGoPushBlocked &&
    liveAuth &&
    sessionReady &&
    session.signedIn &&
    (approvalStatus === 'approved' || approvalStatus === 'pending_approval');

  useEffect(() => {
    if (!session.signedIn) {
      lastTokenRef.current = null;
      registeringRef.current = false;
    }
  }, [session.signedIn]);

  useEffect(() => {
    if (expoGoPushBlocked) {
      if (liveAuth && session.signedIn) {
        captureContractShape({
          endpoint: 'POST /api/driver/v1/devices/push-token',
          httpStatus: 0,
          success: false,
          body: { note: 'expo_go_push_unavailable' },
          notes: [
            'Expo Go SDK 53+ — Android remote push removed; use a development build for push tokens. Order polling still works.',
          ],
        });
      }
      return;
    }

    if (!canRegister) return;
    if (Platform.OS === 'web') return;

    let cancelled = false;

    async function register() {
      if (registeringRef.current) return;
      registeringRef.current = true;
      try {
        if (!Device.isDevice) {
          captureContractShape({
            endpoint: 'POST /api/driver/v1/devices/push-token',
            httpStatus: 0,
            success: false,
            body: { note: 'skipped_simulator' },
            notes: ['Push token registration skipped — physical device required'],
          });
          return;
        }

        const permission = await Notifications.requestPermissionsAsync();
        if (permission.status !== 'granted') {
          captureContractShape({
            endpoint: 'POST /api/driver/v1/devices/push-token',
            httpStatus: 0,
            success: false,
            body: { note: 'permission_denied', status: permission.status },
            notes: ['Notification permission not granted — no token registered'],
          });
          return;
        }

        if (Platform.OS === 'android') {
          try {
            await Notifications.setNotificationChannelAsync('incoming-orders', {
              name: 'Incoming orders',
              // MAX = 5 (expo-notifications AndroidImportance); avoid namespace enum for lint.
              importance: 5,
              vibrationPattern: [0, 250, 250, 250],
            });
          } catch (error) {
            captureContractShape({
              endpoint: 'POST /api/driver/v1/devices/push-token',
              httpStatus: 0,
              success: false,
              body: {
                note: 'channel_setup_failed',
                error: error instanceof Error ? error.message : String(error),
              },
              notes: ['Notification channel setup failed — continuing without channel'],
            });
          }
        }

        const projectId = resolveProjectId();
        if (!projectId) {
          captureContractShape({
            endpoint: 'POST /api/driver/v1/devices/push-token',
            httpStatus: 0,
            success: false,
            body: { note: 'missing_project_id' },
            notes: ['EAS projectId missing — cannot obtain Expo push token'],
          });
          return;
        }

        let token: string | null = null;
        try {
          const expoPush = await Notifications.getExpoPushTokenAsync({ projectId });
          token = expoPush.data?.trim() || null;
        } catch (error) {
          captureContractShape({
            endpoint: 'POST /api/driver/v1/devices/push-token',
            httpStatus: 0,
            success: false,
            body: {
              note: 'token_unavailable',
              error: error instanceof Error ? error.message : String(error),
            },
            notes: [
              'Expo Go / runtime cannot provide a push token — development build likely required (SDK 53+ Android Expo Go)',
            ],
          });
          return;
        }

        if (!token || cancelled) return;
        if (!shouldRegisterPushToken(lastTokenRef.current, token)) return;

        const platform = mapPushPlatform(Platform.OS);
        if (!platform || platform === 'web') return;

        const result = await registerDevicePushToken({
          platform,
          token,
          deviceId: Device.modelId ?? Device.modelName ?? undefined,
        });
        captureContractShape({
          endpoint: 'POST /api/driver/v1/devices/push-token',
          httpStatus: result.status,
          success: result.ok,
          body: result.body,
          notes: [
            'PROPOSED body — Expo push token sent as token (unverified vs FCM native)',
            `platform=${platform}`,
          ],
        });
        if (result.ok) {
          lastTokenRef.current = token;
        }
      } finally {
        registeringRef.current = false;
      }
    }

    void register();

    let tokenSub: { remove: () => void } | null = null;
    try {
      tokenSub = Notifications.addPushTokenListener((event) => {
        const next = event.data?.trim();
        if (!next) return;
        lastTokenRef.current = null;
        void register();
      });
    } catch (error) {
      captureContractShape({
        endpoint: 'POST /api/driver/v1/devices/push-token',
        httpStatus: 0,
        success: false,
        body: {
          note: 'push_token_listener_unavailable',
          error: error instanceof Error ? error.message : String(error),
        },
        notes: ['addPushTokenListener unavailable — registration still attempted once'],
      });
    }

    return () => {
      cancelled = true;
      tokenSub?.remove();
    };
  }, [canRegister, liveAuth, session.signedIn]);

  useEffect(() => {
    if (expoGoPushBlocked) return;

    let received: { remove: () => void } | null = null;
    let response: { remove: () => void } | null = null;
    try {
      received = Notifications.addNotificationReceivedListener((notification) => {
        const parsed = parseIncomingOrderPushData(notification.request.content.data);
        if (!parsed.isIncomingOrderHint) return;
        void handleRemoteIncomingOrder({
          orderId: parsed.orderId,
          assignmentId: parsed.assignmentId,
          assignmentVersion: parsed.assignmentVersion,
        });
      });
      response = Notifications.addNotificationResponseReceivedListener((event) => {
        const parsed = parseIncomingOrderPushData(event.notification.request.content.data);
        if (!parsed.isIncomingOrderHint) return;
        void handleRemoteIncomingOrder({
          orderId: parsed.orderId,
          assignmentId: parsed.assignmentId,
          assignmentVersion: parsed.assignmentVersion,
        });
      });
    } catch {
      // Local/foreground listeners unavailable in this runtime — assignment polling remains.
    }
    return () => {
      received?.remove();
      response?.remove();
    };
  }, [handleRemoteIncomingOrder]);

  return null;
}
