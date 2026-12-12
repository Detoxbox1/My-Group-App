import { LiquidGlassProvider as NativeLiquidGlassProvider } from 'expo-liquid-glass-ui-android';
import { type ReactNode } from 'react';

export function LiquidGlassProvider({ children }: { children: ReactNode }) {
  return <NativeLiquidGlassProvider quality="auto">{children}</NativeLiquidGlassProvider>;
}
