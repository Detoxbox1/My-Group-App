import { BlurView } from 'expo-blur';
import { type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

export type GlassMaterial = 'clear' | 'frosted' | 'tinted' | 'danger';

interface GlassSurfaceProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  material?: GlassMaterial;
  blur?: number;
  borderRadius?: number;
  testID?: string;
}

/** Native-friendly port of the reference glass surfaces: soft frost, clear rim, calm tint. */
export function GlassSurface({ children, style, material = 'clear', blur = 24, borderRadius, testID }: GlassSurfaceProps) {
  const { isDark } = useTheme();
  const flatStyle = StyleSheet.flatten(style);
  const radius = borderRadius ?? (typeof flatStyle?.borderRadius === 'number' ? flatStyle.borderRadius : 24);
  const fill = material === 'tinted'
    ? (isDark ? 'rgba(8,107,250,0.34)' : 'rgba(8,107,250,0.24)')
    : material === 'danger'
      ? (isDark ? 'rgba(255,71,87,0.20)' : 'rgba(255,71,87,0.14)')
      : material === 'frosted'
        ? (isDark ? 'rgba(40,40,40,0.62)' : 'rgba(255,255,255,0.85)')
        : (isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.60)');
  const rim = isDark
    ? material === 'frosted' ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.15)'
    : material === 'frosted' ? 'rgba(0,0,0,0.04)' : 'rgba(0,0,0,0.10)';

  return (
    <View
      testID={testID}
      style={[
        styles.surface,
        { borderRadius: radius, borderColor: rim },
        style,
      ]}>
      <BlurView
        pointerEvents="none"
        intensity={blur}
        tint={isDark ? 'dark' : 'light'}
        blurReductionFactor={4}
        blurMethod="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: fill }]}
      />
      {children}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rim, { borderRadius: radius, borderColor: rim }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    position: 'relative',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  rim: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
