import { Feather } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import type { DriverMenuIcon } from '@/navigation/driverMenu';

type SidebarIconProps = {
  name: DriverMenuIcon;
  color: string;
  size?: number;
};

type Glyph = ComponentProps<typeof Feather>['name'];

const ICON_MAP: Record<DriverMenuIcon, Glyph> = {
  home: 'home',
  orders: 'clipboard',
  delivery: 'truck',
  shifts: 'calendar',
  history: 'clock',
  referral: 'users',
  bonus: 'gift',
  wallet: 'credit-card',
  profile: 'user',
  loginHistory: 'activity',
  finance: 'dollar-sign',
  performance: 'bar-chart-2',
  cod: 'dollar-sign',
  transactions: 'repeat',
  invoice: 'file-text',
  support: 'help-circle',
  settings: 'settings',
  duty: 'radio',
  logout: 'log-out',
};

/** Outline menu glyphs via Feather (web + native). */
export function SidebarIcon({ name, color, size = 22 }: SidebarIconProps) {
  return (
    <Feather name={ICON_MAP[name]} size={size} color={color} accessibilityElementsHidden />
  );
}
