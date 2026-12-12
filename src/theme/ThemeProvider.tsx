import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { darkColors, lightColors, type ThemeColors } from './index';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  isDark: boolean;
  colors: ThemeColors;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  setMode: () => {},
  isDark: true,
  colors: darkColors,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    void AsyncStorage.setItem('my-group.theme-mode', next).catch(() => {});
  }, []);

  // Keep SSR and the first client render identical, then restore the user's
  // locally saved appearance preference after hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem('my-group.theme-mode').then((saved) => {
      if (active && (saved === 'light' || saved === 'dark' || saved === 'system')) setModeState(saved);
    }).catch(() => {}).finally(() => {
      if (active) setMounted(true);
    });
    return () => { active = false; };
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const isDark = !mounted ? true : mode === 'system' ? system !== 'light' : mode === 'dark';
    return { mode, setMode, isDark, colors: isDark ? darkColors : lightColors };
  }, [mode, system, mounted, setMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
