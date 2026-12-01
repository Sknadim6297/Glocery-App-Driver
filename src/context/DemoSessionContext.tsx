import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Context,
  type ReactNode,
} from 'react';

import { logoutDriverSession } from '@/api/auth/driverAuthClient';
import { captureContractShape } from '@/api/auth/saveContractShape';
import {
  clearDriverAuthSession,
  configureDriverAuthHeaderProvider,
} from '@/api/auth/sessionBootstrap';
import { isDemoAuthAllowed, isLiveDriverAuthEnabled } from '@/api/mode';
import { setSessionInvalidHandler } from '@/api/session/sessionInvalidation';
import { runSessionTeardown } from '@/api/session/sessionTeardown';
import { readSecureSessionTokensSafe } from '@/api/session/secureSessionStore';
import { DEMO_OTP_CODE, UI_PREVIEW_MODE } from '@/constants/preview';
import { stopLocationHeartbeatTimer } from '@/location/locationHeartbeatRuntime';

type DemoSession = {
  /** In-memory signed-in flag; live tokens live in SecureStore when auth test/live is on. */
  phone: string;
  signedIn: boolean;
};

type DemoSessionContextValue = {
  session: DemoSession;
  /** False until cold-start restore finishes (live auth) or immediately true (demo). */
  sessionReady: boolean;
  nationalNumber: string;
  setNationalNumber: (value: string) => void;
  signInWithDemoOtp: (otp: string) => { ok: true } | { ok: false; message: string };
  /** Mark in-memory session after a verified live login (tokens already stored). */
  signInLiveVerified: (phone: string) => void;
  markSessionReady: () => void;
  /**
   * Best-effort backend logout + secure token clear + local driver-state teardown.
   * Always clears local session even when the network call fails or the token is expired.
   */
  signOut: () => Promise<void>;
  isPreview: boolean;
  isLiveAuth: boolean;
};

/** Keep one Context identity across Fast Refresh so providers/consumers do not desync. */
const SESSION_CONTEXT_KEY = '__MayapurBazaarDriver_DemoSessionContext';
const globalStore = globalThis as typeof globalThis & {
  [SESSION_CONTEXT_KEY]?: Context<DemoSessionContextValue | null>;
};
const DemoSessionContext =
  globalStore[SESSION_CONTEXT_KEY] ??
  createContext<DemoSessionContextValue | null>(null);
globalStore[SESSION_CONTEXT_KEY] = DemoSessionContext;

const EMPTY_SESSION: DemoSession = { phone: '', signedIn: false };

export function DemoSessionProvider({ children }: { children: ReactNode }) {
  const [nationalNumber, setNationalNumber] = useState('');
  const [session, setSession] = useState<DemoSession>(EMPTY_SESSION);
  const liveAuth = isLiveDriverAuthEnabled();
  const [sessionReady, setSessionReady] = useState(!liveAuth);

  const markSessionReady = useCallback(() => {
    setSessionReady(true);
  }, []);

  const clearLocalSession = useCallback(async () => {
    stopLocationHeartbeatTimer();
    await runSessionTeardown();
    setNationalNumber('');
    setSession(EMPTY_SESSION);
  }, []);

  useEffect(() => {
    setSessionInvalidHandler(async () => {
      // Expired/invalid refresh path — tokens already cleared by recoverFromUnauthorized.
      stopLocationHeartbeatTimer();
      await runSessionTeardown();
      setNationalNumber('');
      setSession(EMPTY_SESSION);
    });
    return () => setSessionInvalidHandler(null);
  }, []);

  const signInLiveVerified = useCallback((phone: string) => {
    const digits = phone.replace(/\D/g, '');
    setSession((prev) => {
      if (prev.signedIn && prev.phone === digits) return prev;
      return { phone: digits, signedIn: true };
    });
  }, []);

  const signInWithDemoOtp = useCallback(
    (otp: string) => {
      if (!isDemoAuthAllowed()) {
        return {
          ok: false as const,
          message: 'Demo login is disabled while live Driver auth is enabled.',
        };
      }
      const cleaned = otp.replace(/\D/g, '');
      const accepted =
        cleaned === DEMO_OTP_CODE || cleaned.length === DEMO_OTP_CODE.length;
      if (!accepted) {
        return { ok: false as const, message: `Enter code ${DEMO_OTP_CODE} to continue.` };
      }
      const phone =
        nationalNumber.replace(/\D/g, '').length === 10 ? nationalNumber : '9999999999';
      setSession({ phone, signedIn: true });
      return { ok: true as const };
    },
    [nationalNumber],
  );

  const signOut = useCallback(async () => {
    // Stop GPS immediately — do not wait on network.
    stopLocationHeartbeatTimer();

    if (liveAuth) {
      try {
        const stored = await readSecureSessionTokensSafe();
        if (stored.value?.accessToken) {
          await configureDriverAuthHeaderProvider();
          const result = await logoutDriverSession({
            refreshToken: stored.value.refreshToken ?? undefined,
          });
          captureContractShape({
            endpoint: 'POST /api/driver/v1/auth/logout',
            httpStatus: result.status,
            success: result.ok,
            body: result.body,
            notes: [
              'authenticated logout',
              result.ok ? 'server Success' : 'network/auth failure — local clear continues',
            ],
          });
        }
      } catch {
        // Expired token / offline — still clear local state.
      }
      await clearDriverAuthSession();
    }

    await clearLocalSession();
  }, [clearLocalSession, liveAuth]);

  const value = useMemo<DemoSessionContextValue>(
    () => ({
      session,
      sessionReady,
      nationalNumber,
      setNationalNumber,
      isPreview: UI_PREVIEW_MODE && !liveAuth,
      isLiveAuth: liveAuth,
      markSessionReady,
      signInWithDemoOtp,
      signInLiveVerified,
      signOut,
    }),
    [
      nationalNumber,
      session,
      sessionReady,
      liveAuth,
      markSessionReady,
      signInWithDemoOtp,
      signInLiveVerified,
      signOut,
    ],
  );

  return <DemoSessionContext.Provider value={value}>{children}</DemoSessionContext.Provider>;
}

export function useDemoSession() {
  const ctx = useContext(DemoSessionContext);
  if (!ctx) {
    throw new Error('useDemoSession must be used within DemoSessionProvider');
  }
  return ctx;
}
