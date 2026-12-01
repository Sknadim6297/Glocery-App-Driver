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

import type { RegistrationDraftPayload } from '@/api/auth/registrationClient';
import { addSessionTeardownListener } from '@/api/session/sessionTeardown';

type Gender = 'male' | 'female';

type RegistrationDraftContextValue = {
  draft: RegistrationDraftPayload;
  setBasicDetails: (input: {
    firstName: string;
    middleName: string;
    lastName: string;
    gender: Gender;
    dateOfBirth: string;
  }) => void;
  setAddressDetails: (input: {
    houseNumber: string;
    buildingName: string;
    landmark: string;
    city: string;
    state: string;
    pincode: string;
  }) => void;
  setVehicleDetails: (input: {
    vehicleType: string;
    vehicleRegistrationNumber: string;
  }) => void;
  resetDraft: () => void;
};

const EMPTY_DRAFT: RegistrationDraftPayload = {
  firstName: '',
  middleName: '',
  lastName: '',
  gender: 'male',
  dateOfBirth: '',
  houseNumber: '',
  buildingName: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  vehicleType: '',
  vehicleRegistrationNumber: '',
};

const DRAFT_CONTEXT_KEY = '__MayapurBazaarDriver_RegistrationDraftContext';
const DRAFT_STATE_KEY = '__MayapurBazaarDriver_RegistrationDraftState';
const DRAFT_STORAGE_KEY = 'mayapur.driver.registration.draft';

const globalStore = globalThis as typeof globalThis & {
  [DRAFT_CONTEXT_KEY]?: Context<RegistrationDraftContextValue | null>;
  [DRAFT_STATE_KEY]?: RegistrationDraftPayload;
};
const RegistrationDraftContext =
  globalStore[DRAFT_CONTEXT_KEY] ?? createContext<RegistrationDraftContextValue | null>(null);
globalStore[DRAFT_CONTEXT_KEY] = RegistrationDraftContext;

function readPersistedDraft(): RegistrationDraftPayload {
  if (globalStore[DRAFT_STATE_KEY]) {
    return { ...EMPTY_DRAFT, ...globalStore[DRAFT_STATE_KEY] };
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<RegistrationDraftPayload>;
        return { ...EMPTY_DRAFT, ...parsed };
      }
    }
  } catch {
    // ignore corrupt storage
  }
  return EMPTY_DRAFT;
}

function persistDraft(next: RegistrationDraftPayload): void {
  globalStore[DRAFT_STATE_KEY] = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore quota / private mode
  }
}

export function RegistrationDraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<RegistrationDraftPayload>(() => readPersistedDraft());

  useEffect(() => {
    persistDraft(draft);
  }, [draft]);

  const setBasicDetails = useCallback(
    (input: {
      firstName: string;
      middleName: string;
      lastName: string;
      gender: Gender;
      dateOfBirth: string;
    }) => {
      setDraft((prev) => ({ ...prev, ...input }));
    },
    [],
  );

  const setAddressDetails = useCallback(
    (input: {
      houseNumber: string;
      buildingName: string;
      landmark: string;
      city: string;
      state: string;
      pincode: string;
    }) => {
      setDraft((prev) => ({
        ...prev,
        houseNumber: input.houseNumber,
        buildingName: input.buildingName,
        landmark: input.landmark,
        city: input.city,
        state: input.state,
        pincode: input.pincode,
      }));
    },
    [],
  );

  const setVehicleDetails = useCallback(
    (input: { vehicleType: string; vehicleRegistrationNumber: string }) => {
      setDraft((prev) => ({
        ...prev,
        vehicleType: input.vehicleType,
        vehicleRegistrationNumber: input.vehicleRegistrationNumber,
      }));
    },
    [],
  );

  const resetDraft = useCallback(() => {
    setDraft(EMPTY_DRAFT);
    persistDraft(EMPTY_DRAFT);
  }, []);

  useEffect(() => addSessionTeardownListener(() => {
    setDraft(EMPTY_DRAFT);
    persistDraft(EMPTY_DRAFT);
  }), []);

  const value = useMemo(
    () => ({
      draft,
      setBasicDetails,
      setAddressDetails,
      setVehicleDetails,
      resetDraft,
    }),
    [draft, setBasicDetails, setAddressDetails, setVehicleDetails, resetDraft],
  );

  return (
    <RegistrationDraftContext.Provider value={value}>{children}</RegistrationDraftContext.Provider>
  );
}

export function useRegistrationDraft() {
  const ctx = useContext(RegistrationDraftContext);
  if (!ctx) {
    throw new Error('useRegistrationDraft must be used within RegistrationDraftProvider');
  }
  return ctx;
}
