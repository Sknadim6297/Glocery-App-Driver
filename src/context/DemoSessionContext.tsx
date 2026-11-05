import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { DEMO_OTP_CODE, UI_PREVIEW_MODE } from '@/constants/preview';

type DemoSession = {
  /** In-memory session until live auth is connected. */
  phone: string;
  signedIn: boolean;
};

type DemoSessionContextValue = {
  session: DemoSession;
  nationalNumber: string;
  setNationalNumber: (value: string) => void;
  signInWithDemoOtp: (otp: string) => { ok: true } | { ok: false; message: string };
  signOut: () => void;
  isPreview: boolean;
};

const DemoSessionContext = createContext<DemoSessionContextValue | null>(null);

const EMPTY_SESSION: DemoSession = { phone: '', signedIn: false };

export function DemoSessionProvider({ children }: { children: ReactNode }) {
  const [nationalNumber, setNationalNumber] = useState('');
  const [session, setSession] = useState<DemoSession>(EMPTY_SESSION);

  const value = useMemo<DemoSessionContextValue>(
    () => ({
      session,
      nationalNumber,
      setNationalNumber,
      isPreview: UI_PREVIEW_MODE,
      signInWithDemoOtp(otp: string) {
        const cleaned = otp.replace(/\D/g, '');
        // UI preview: accept the demo code, or any full-length entry for quick screen flow.
        const accepted =
          cleaned === DEMO_OTP_CODE || cleaned.length === DEMO_OTP_CODE.length;
        if (!accepted) {
          return { ok: false, message: `Enter code ${DEMO_OTP_CODE} to continue.` };
        }
        const phone =
          nationalNumber.replace(/\D/g, '').length === 10 ? nationalNumber : '9999999999';
        setSession({ phone, signedIn: true });
        return { ok: true };
      },
      signOut() {
        setSession(EMPTY_SESSION);
      },
    }),
    [nationalNumber, session],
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
