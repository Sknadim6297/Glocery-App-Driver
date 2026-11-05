import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';

import type { DriverMenuIcon } from '@/navigation/driverMenu';

type SidebarIconProps = {
  name: DriverMenuIcon;
  color: string;
  size?: number;
};

type Glyph = ComponentProps<typeof MaterialCommunityIcons>['name'];

const ICON_MAP: Record<DriverMenuIcon, Glyph> = {
  home: 'home-outline',
  orders: 'clipboard-text-outline',
  delivery: 'truck-delivery-outline',
  shifts: 'calendar-month-outline',
  history: 'clock-outline',
  referral: 'account-multiple-outline',
  bonus: 'wallet-outline',
  wallet: 'wallet-outline',
  training: 'monitor',
  profile: 'account-outline',
  loginHistory: 'calendar-clock-outline',
  finance: 'cash-multiple',
  performance: 'chart-bar',
  cod: 'cash',
  transactions: 'swap-horizontal',
  invoice: 'file-document-outline',
  refresh: 'refresh',
  sync: 'sync',
  support: 'help-circle-outline',
  settings: 'cog-outline',
  duty: 'record-circle-outline',
  logout: 'logout',
};

/** Outline menu glyphs via Expo vector icons (web + native). */
export function SidebarIcon({ name, color, size = 22 }: SidebarIconProps) {
  return (
    <MaterialCommunityIcons
      name={ICON_MAP[name]}
      size={size}
      color={color}
      accessibilityElementsHidden
    />
  );
}
