import React, { createContext, useContext, useMemo, useState } from 'react';
import { HESTIA_THEME } from '@hestia/shared';

export type ThemeMode = 'dark' | 'light';

export interface AppColors {
  mode: ThemeMode;
  primary: string;
  primaryHover: string;
  primaryDeep: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  priceDown: string;
  priceUp: string;
  warning: string;
}

interface ThemeContextValue {
  colors: AppColors;
  mode: ThemeMode;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('dark');

  const value = useMemo<ThemeContextValue>(() => {
    const palette = mode === 'dark' ? HESTIA_THEME.dark : HESTIA_THEME.light;
    const colors: AppColors = {
      mode,
      primary: HESTIA_THEME.brand.primary,
      primaryHover: HESTIA_THEME.brand.primaryHover,
      primaryDeep: HESTIA_THEME.brand.primaryDeep,
      background: palette.background,
      surface: palette.surface,
      surfaceElevated: mode === 'dark' ? '#1B2130' : '#F1F5F9',
      border: palette.border,
      textPrimary: palette.textPrimary,
      textSecondary: palette.textSecondary,
      priceDown: HESTIA_THEME.semantic.priceDown,
      priceUp: HESTIA_THEME.semantic.priceUp,
      warning: HESTIA_THEME.semantic.warning,
    };

    return {
      colors,
      mode,
      toggleTheme: () => setMode((prev) => (prev === 'dark' ? 'light' : 'dark')),
    };
  }, [mode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
