/**
 * Mayapur Bazaar Driver design tokens.
 * Quiet chrome, brand yellow as controlled accent, warm neutrals.
 * Spacing/type craft adapted from Unslop by Damir Sokolovsky (CC BY 4.0).
 */

export const colors = {
  /** Brand accent — primary CTAs only */
  primary: '#FFD633',
  primaryDark: '#E6BE1F',
  primaryInk: '#6B4A09',
  softYellow: '#FFF8E0',
  iconBadge: '#FFF3BF',

  /** Surfaces */
  background: '#F8F9F6',
  canvas: '#F8F9F6',
  softBackground: '#F1F2EE',
  warmBackground: '#F8F9F6',
  cream: '#F8F9F6',
  welcomeSoft: '#F1F2EE',
  surface: '#FFFFFF',
  white: '#FFFFFF',
  black: '#000000',

  /** Type */
  text: '#171A20',
  ink: '#171A20',
  textSecondary: '#667085',
  welcomeMuted: '#667085',
  textOnPrimary: '#171A20',
  textOnPrimaryMuted: 'rgba(23, 26, 32, 0.68)',

  /** Lines */
  border: '#E5E7EB',
  borderSubtle: '#EEF0F3',

  /** Semantic */
  success: '#16805D',
  warning: '#A66B08',
  danger: '#C93636',
  pending: '#A66B08',

  iconSurface: '#171A20',
  brightYellow: '#FFD633',
  onlineWash: '#E8F5F0',
  onlineTitle: '#0F6B4C',
} as const;

/** Prefer flat fills; keep for legacy screens that still reference gradients. */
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

/** 4/8-point spacing scale */
export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  section: 40,
} as const;

/** Nested radius: controls 8–10, cards 12–16 */
export const radii = {
  xs: 8,
  sm: 10,
  md: 12,
  lg: 16,
  sheet: 20,
  pill: 999,
} as const;

export const control = {
  button: 48,
  input: 48,
  icon: 44,
  chip: 32,
  touch: 44,
} as const;

export const typeScale = {
  display: { size: 26, line: 32 },
  title: { size: 22, line: 28 },
  titleSm: { size: 20, line: 26 },
  heading: { size: 17, line: 22 },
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
    shadowColor: '#171A20',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  soft: {
    shadowColor: '#171A20',
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  fab: {
    shadowColor: '#171A20',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
} as const;

/** Desktop web content cap + touch targets */
export const layout = {
  maxContentWidth: 480,
  pagePadding: space.lg,
  touchTarget: control.touch,
  buttonHeight: control.button,
} as const;
