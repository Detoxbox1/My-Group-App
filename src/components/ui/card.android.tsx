import { type ReactNode } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import { GlassCard } from 'expo-liquid-glass-ui-android';

import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

interface CardProps {
  children: ReactNode;
  style?: ViewStyle;
  padded?: boolean;
  testID?: string;
}

export function Card({ children, style, padded = true, testID }: CardProps) {
  const { colors, isDark } = useTheme();
  const customTint = StyleSheet.flatten(style)?.backgroundColor;

  return (
    <GlassCard
      testID={testID}
      dark={isDark}
      quality="auto"
      tintColor={customTint ?? (isDark ? 'rgba(14,34,71,0.62)' : 'rgba(255,255,255,0.62)')}
      blur={2}
      refraction={10}
      chroma={0.04}
      highlight={0.7}
      style={[
        {
          borderRadius: radii.lg,
          borderWidth: 1,
          borderColor: colors.border,
          padding: padded ? spacing.lg : 0,
        },
        style,
      ]}>
      {children}
    </GlassCard>
  );
}
