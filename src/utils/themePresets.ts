export type AppColorTheme = 'cobalt' | 'emerald-grid' | 'indigo-power' | 'amber-voltage';

export interface ThemePresetMeta {
  id: AppColorTheme;
  name: string;
  subtitle: string;
  swatchPrimary: string;
  swatchSidebar: string;
  swatchGlow: string;
}

export const APP_THEME_PRESETS: ThemePresetMeta[] = [
  {
    id: 'cobalt',
    name: 'PLN Cobalt Azure',
    subtitle: 'Biru elektrik modern & kontras tinggi',
    swatchPrimary: '#0284C7',
    swatchSidebar: '#081B38',
    swatchGlow: '#38BDF8',
  },
  {
    id: 'emerald-grid',
    name: 'Emerald Teal Grid',
    subtitle: 'Hijau zamrud segar & profesional',
    swatchPrimary: '#0D9488',
    swatchSidebar: '#052928',
    swatchGlow: '#2DD4BF',
  },
  {
    id: 'indigo-power',
    name: 'Royal Indigo Power',
    subtitle: 'Indigo elegan berenergi tinggi',
    swatchPrimary: '#4F46E5',
    swatchSidebar: '#12153D',
    swatchGlow: '#818CF8',
  },
  {
    id: 'amber-voltage',
    name: 'Amber Voltage Navy',
    subtitle: 'Kuning emas PLN & biru navy klasik',
    swatchPrimary: '#F59E0B',
    swatchSidebar: '#0B162C',
    swatchGlow: '#FBBF24',
  },
];

export const DEFAULT_COLOR_THEME: AppColorTheme = 'cobalt';
export const COLOR_THEME_STORAGE_KEY = 'sm_color_theme_v1';

export function getSavedColorTheme(): AppColorTheme {
  try {
    const saved = localStorage.getItem(COLOR_THEME_STORAGE_KEY) as AppColorTheme | null;
    if (saved && APP_THEME_PRESETS.some((t) => t.id === saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_COLOR_THEME;
}
