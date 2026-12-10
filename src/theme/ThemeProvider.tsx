import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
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
  const [mode, setMode] = useState<ThemeMode>('system');

  // SSR hydration guard: the server pass and the first client render must
  // produce identical markup. We pin both to the dark theme, then follow the
  // device scheme (or the user's choice) once mounted.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      setMounted(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const isDark = !mounted ? true : mode === 'system' ? system !== 'light' : mode === 'dark';
    return { mode, setMode, isDark, colors: isDark ? darkColors : lightColors };
  }, [mode, system, mounted]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
