/**
 * MayapurBazaar Driver premium theme
 * Warm cream surfaces + brand yellow CTAs; dark charcoal type.
 */

export const colors = {
  primary: '#FFD633',
  primaryDark: '#E6BE1F',
  primaryInk: '#6B4A09',
  ink: '#0B1220',
  softYellow: '#FFF6D6',
  background: '#FFFFFF',
  surface: '#FFFFFF',
  softBackground: '#F7F1E8',
  warmBackground: '#FBF6EB',
  text: '#0B1220',
  textSecondary: '#596679',
  textOnPrimary: '#0B1220',
  textOnPrimaryMuted: 'rgba(11, 18, 32, 0.68)',
  border: '#E6DCC8',
  borderSubtle: '#EFE7D8',
  success: '#0E8F62',
  warning: '#A16207',
  danger: '#C42B36',
  iconSurface: '#0B1220',
  white: '#FFFFFF',
  black: '#000000',
  brightYellow: '#FFD633',
  cream: '#FBF6EB',
  welcomeSoft: '#F3EBD8',
  welcomeMuted: '#596679',
  iconBadge: '#FFF0B8',
  canvas: '#FBF6EB',
  onlineWash: '#E8F8F1',
  onlineTitle: '#0B5C40',
} as const;

export const headerGradient = ['#FFE680', '#FFD633', '#E6BE1F'] as const;

/**
 * Each font file is registered under its own family name.
 * Set `fontFamily` to the matching face. `fontWeight` does not select another file.
 */
export const fonts = {
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semibold: 'DMSans_600SemiBold',
  bold: 'DMSans_700Bold',
  /** Display / hero headlines only */
  extrabold: 'Inter_800ExtraBold',
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  xs: 10,
  sm: 14,
  md: 18,
  lg: 22,
  sheet: 28,
  pill: 999,
} as const;

export const control = {
  button: 54,
  input: 50,
  icon: 44,
  chip: 36,
  touch: 44,
} as const;

export const typeScale = {
  display: { size: 30, line: 36 },
  title: { size: 22, line: 28 },
  heading: { size: 18, line: 24 },
  body: { size: 15, line: 22 },
  label: { size: 14, line: 20 },
  caption: { size: 12, line: 16 },
  micro: { size: 11, line: 14 },
} as const;

export const motion = {
  press: 120,
  enter: 220,
  expand: 260,
  sheet: 280,
} as const;

export const shadow = {
  card: {
    shadowColor: '#0B1220',
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  soft: {
    shadowColor: '#0B1220',
    shadowOpacity: 0.035,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  fab: {
    shadowColor: '#0B1220',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
} as const;
