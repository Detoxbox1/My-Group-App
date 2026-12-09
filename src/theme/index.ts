/**
 * My Group — Design Tokens (single source of truth)
 * Colors: Dark Navy #07132B · Electric Blue #086BFA · Purple #742BEB · White #FFFFFF
 * Rule #10: no hard-coded colors/spacing in screens — use these tokens.
 */

export const palette = {
  navy: '#07132B',
  navySoft: '#0B1E3F',
  navyCard: '#0E2247',
  blue: '#086BFA',
  blueSoft: '#0B57D0',
  purple: '#742BEB',
  purpleSoft: '#5B21B6',
  white: '#FFFFFF',
  success: '#2ED573',
  warning: '#FFA502',
  danger: '#FF4757',
  gray: '#8FA3C8',
  grayDark: '#5A6B8C',
} as const;

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  primary: string;
  accent: string;
  text: string;
  textSecondary: string;
  textOnPrimary: string;
  border: string;
  success: string;
  warning: string;
  danger: string;
  overlay: string;
  tabBar: string;
  inputBg: string;
}

export const darkColors: ThemeColors = {
  background: palette.navy,
  surface: palette.navyCard,
  surfaceAlt: palette.navySoft,
  primary: palette.blue,
  accent: palette.purple,
  text: palette.white,
  textSecondary: palette.gray,
  textOnPrimary: palette.white,
  border: 'rgba(255,255,255,0.08)',
  success: palette.success,
  warning: palette.warning,
  danger: palette.danger,
  overlay: 'rgba(7,19,43,0.72)',
  tabBar: '#0A1B38',
  inputBg: 'rgba(255,255,255,0.06)',
};

export const lightColors: ThemeColors = {
  background: '#F4F7FF',
  surface: palette.white,
  surfaceAlt: '#EAF0FB',
  primary: palette.blue,
  accent: palette.purple,
  text: palette.navy,
  textSecondary: palette.grayDark,
  textOnPrimary: palette.white,
  border: 'rgba(7,19,43,0.08)',
  success: '#1FA85C',
  warning: '#E08600',
  danger: '#E63946',
  overlay: 'rgba(244,247,255,0.72)',
  tabBar: palette.white,
  inputBg: 'rgba(7,19,43,0.05)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 32, fontWeight: '700' as const, letterSpacing: -0.5 },
  title: { fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.3 },
  heading: { fontSize: 20, fontWeight: '700' as const },
  subtitle: { fontSize: 16, fontWeight: '600' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  bodyBold: { fontSize: 15, fontWeight: '600' as const },
  caption: { fontSize: 13, fontWeight: '400' as const },
  tiny: { fontSize: 11, fontWeight: '500' as const },
} as const;

export const shadow = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 4,
  },
  floating: {
    shadowColor: '#086BFA',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
} as const;

export const gradient = {
  brand: ['#086BFA', '#742BEB'] as const,
  brandSoft: ['rgba(8,107,250,0.18)', 'rgba(116,43,235,0.18)'] as const,
};
