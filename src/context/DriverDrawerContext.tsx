import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

type DriverDrawerContextValue = {
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
};

const DriverDrawerContext = createContext<DriverDrawerContextValue | null>(null);

/** Drawer open state only — duty/online is owned by DemoDutyContext. */
export function DriverDrawerProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  const openDrawer = useCallback(() => setIsOpen(true), []);
  const closeDrawer = useCallback(() => setIsOpen(false), []);
  const toggleDrawer = useCallback(() => setIsOpen((prev) => !prev), []);

  const value = useMemo(
    () => ({
      isOpen,
      openDrawer,
      closeDrawer,
      toggleDrawer,
    }),
    [isOpen, openDrawer, closeDrawer, toggleDrawer],
  );

  return <DriverDrawerContext.Provider value={value}>{children}</DriverDrawerContext.Provider>;
}

export function useDriverDrawer() {
  const ctx = useContext(DriverDrawerContext);
  if (!ctx) {
    throw new Error('useDriverDrawer must be used within DriverDrawerProvider');
  }
  return ctx;
}
