import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { addSessionTeardownListener } from '@/api/session/sessionTeardown';
import type {
  DocumentSlotId,
  ElectricScooterCategory,
  IdentityProofType,
  VehicleType,
} from '@/constants/vehicleDocuments';
import {
  applyElectricCategoryChange,
  applyVehicleTypeChange,
  createEmptyRegistrationDocuments,
  markDocumentsSubmitted,
  setDocumentFile,
  validateRegistrationDocuments,
  type FieldErrors,
  type LocalDocumentFile,
  type RegistrationDocumentsSnapshot,
  type ValidateOptions,
} from '@/registration/vehicleDocumentState';

type RegistrationDocumentsContextValue = {
  snapshot: RegistrationDocumentsSnapshot;
  setVehicleType: (type: VehicleType) => void;
  setElectricCategory: (category: ElectricScooterCategory) => void;
  setIdentityProof: (proof: IdentityProofType) => void;
  setRegistrationNumber: (value: string) => void;
  setLicenceExpiry: (value: string) => void;
  setInsuranceExpiry: (value: string) => void;
  setBrandModel: (value: string) => void;
  upsertFile: (slotId: DocumentSlotId, file: LocalDocumentFile | null) => void;
  validate: (options?: ValidateOptions) => { ok: true } | { ok: false; errors: FieldErrors };
  markSubmitted: () => void;
  resetRegistrationDocuments: () => void;
};

const RegistrationDocumentsContext = createContext<RegistrationDocumentsContextValue | null>(
  null,
);

export function RegistrationDocumentsProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<RegistrationDocumentsSnapshot>(() =>
    createEmptyRegistrationDocuments(),
  );

  const setVehicleType = useCallback((type: VehicleType) => {
    setSnapshot((prev) => applyVehicleTypeChange(prev, type));
  }, []);

  const setElectricCategory = useCallback((category: ElectricScooterCategory) => {
    setSnapshot((prev) => applyElectricCategoryChange(prev, category));
  }, []);

  const setIdentityProof = useCallback((proof: IdentityProofType) => {
    setSnapshot((prev) => ({ ...prev, identityProof: proof, submittedAt: null }));
  }, []);

  const setRegistrationNumber = useCallback((value: string) => {
    setSnapshot((prev) => ({ ...prev, registrationNumber: value, submittedAt: null }));
  }, []);

  const setLicenceExpiry = useCallback((value: string) => {
    setSnapshot((prev) => ({ ...prev, licenceExpiry: value, submittedAt: null }));
  }, []);

  const setInsuranceExpiry = useCallback((value: string) => {
    setSnapshot((prev) => ({ ...prev, insuranceExpiry: value, submittedAt: null }));
  }, []);

  const setBrandModel = useCallback((value: string) => {
    setSnapshot((prev) => ({ ...prev, brandModel: value, submittedAt: null }));
  }, []);

  const upsertFile = useCallback((slotId: DocumentSlotId, file: LocalDocumentFile | null) => {
    setSnapshot((prev) => setDocumentFile(prev, slotId, file));
  }, []);

  const validate = useCallback(
    (options?: ValidateOptions) => validateRegistrationDocuments(snapshot, options),
    [snapshot],
  );

  const markSubmitted = useCallback(() => {
    setSnapshot((prev) => markDocumentsSubmitted(prev));
  }, []);

  const resetRegistrationDocuments = useCallback(() => {
    setSnapshot(createEmptyRegistrationDocuments());
  }, []);

  useEffect(
    () =>
      addSessionTeardownListener(() => {
        setSnapshot(createEmptyRegistrationDocuments());
      }),
    [],
  );

  const value = useMemo(
    () => ({
      snapshot,
      setVehicleType,
      setElectricCategory,
      setIdentityProof,
      setRegistrationNumber,
      setLicenceExpiry,
      setInsuranceExpiry,
      setBrandModel,
      upsertFile,
      validate,
      markSubmitted,
      resetRegistrationDocuments,
    }),
    [
      snapshot,
      setVehicleType,
      setElectricCategory,
      setIdentityProof,
      setRegistrationNumber,
      setLicenceExpiry,
      setInsuranceExpiry,
      setBrandModel,
      upsertFile,
      validate,
      markSubmitted,
      resetRegistrationDocuments,
    ],
  );

  return (
    <RegistrationDocumentsContext.Provider value={value}>
      {children}
    </RegistrationDocumentsContext.Provider>
  );
}

export function useRegistrationDocuments(): RegistrationDocumentsContextValue {
  const ctx = useContext(RegistrationDocumentsContext);
  if (!ctx) {
    throw new Error('useRegistrationDocuments must be used within RegistrationDocumentsProvider');
  }
  return ctx;
}
