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
  clearRegistrationDocumentSessionFiles,
  deleteOwnedRegistrationDocument,
  loadRegistrationDocumentsSnapshot,
  persistRegistrationDocumentsSnapshot,
} from '@/registration/registrationDocumentFiles';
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
  hydrated: boolean;
  setVehicleType: (type: VehicleType) => void;
  setElectricCategory: (category: ElectricScooterCategory) => void;
  setIdentityProof: (proof: IdentityProofType) => void;
  setRegistrationNumber: (value: string) => void;
  setLicenceExpiry: (value: string) => void;
  setInsuranceExpiry: (value: string) => void;
  setBrandModel: (value: string) => void;
  upsertFile: (slotId: DocumentSlotId, file: LocalDocumentFile | null) => void;
  markNeedsReselection: (slotIds: DocumentSlotId[]) => void;
  validate: (options?: ValidateOptions) => { ok: true } | { ok: false; errors: FieldErrors };
  markProfilePictureUploaded: () => void;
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
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loaded = await loadRegistrationDocumentsSnapshot();
      if (!cancelled && loaded) {
        setSnapshot(loaded);
      }
      if (!cancelled) setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void persistRegistrationDocumentsSnapshot(snapshot);
  }, [snapshot, hydrated]);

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
    setSnapshot((prev) => {
      const previous = prev.files[slotId];
      if (previous?.uri && previous.uri !== file?.uri) {
        void deleteOwnedRegistrationDocument(previous.uri);
      }
      const next = setDocumentFile(prev, slotId, file);
      return slotId === 'profile_photo'
        ? { ...next, profilePictureUploaded: false }
        : next;
    });
  }, []);

  const markNeedsReselection = useCallback((slotIds: DocumentSlotId[]) => {
    if (slotIds.length === 0) return;
    const needed = new Set(slotIds);
    setSnapshot((prev) => {
      const files: RegistrationDocumentsSnapshot['files'] = { ...prev.files };
      for (const slotId of needed) {
        const file = files[slotId];
        if (!file) continue;
        files[slotId] = {
          ...file,
          needsReselection: true,
          status: 'local_selected',
        };
      }
      return { ...prev, files, submittedAt: null };
    });
  }, []);

  const validate = useCallback(
    (options?: ValidateOptions) => validateRegistrationDocuments(snapshot, options),
    [snapshot],
  );

  const markSubmitted = useCallback(() => {
    setSnapshot((prev) => markDocumentsSubmitted(prev));
  }, []);

  const markProfilePictureUploaded = useCallback(() => {
    setSnapshot((prev) => ({
      ...prev,
      profilePictureUploaded: true,
      files: prev.files.profile_photo
        ? {
            ...prev.files,
            profile_photo: {
              ...prev.files.profile_photo,
              status: 'submitted',
              needsReselection: false,
            },
          }
        : prev.files,
    }));
  }, []);

  const resetRegistrationDocuments = useCallback(() => {
    void clearRegistrationDocumentSessionFiles();
    setSnapshot(createEmptyRegistrationDocuments());
  }, []);

  useEffect(
    () =>
      addSessionTeardownListener(() => {
        void clearRegistrationDocumentSessionFiles();
        setSnapshot(createEmptyRegistrationDocuments());
      }),
    [],
  );

  const value = useMemo(
    () => ({
      snapshot,
      hydrated,
      setVehicleType,
      setElectricCategory,
      setIdentityProof,
      setRegistrationNumber,
      setLicenceExpiry,
      setInsuranceExpiry,
      setBrandModel,
      upsertFile,
      markNeedsReselection,
      validate,
      markProfilePictureUploaded,
      markSubmitted,
      resetRegistrationDocuments,
    }),
    [
      snapshot,
      hydrated,
      setVehicleType,
      setElectricCategory,
      setIdentityProof,
      setRegistrationNumber,
      setLicenceExpiry,
      setInsuranceExpiry,
      setBrandModel,
      upsertFile,
      markNeedsReselection,
      validate,
      markProfilePictureUploaded,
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
