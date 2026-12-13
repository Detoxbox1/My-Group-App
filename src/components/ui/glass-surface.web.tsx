import { type CSSProperties, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { GlassLayer } from '@/vendor/liquid-glass/glass-layer';
import { useTheme } from '@/theme/ThemeProvider';

type GlassMaterial = 'clear' | 'frosted' | 'tinted' | 'danger';

interface GlassSurfaceProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  material?: GlassMaterial;
  blur?: number;
  borderRadius?: number;
  testID?: string;
}

/** Runs the reference project's own WebGL2 glass renderer in browsers and Android WebView. */
export function GlassSurface({ children, style, material = 'clear', blur = 3, borderRadius, testID }: GlassSurfaceProps) {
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
  const hostStyle = {
    display: 'flex',
    flexDirection: 'column',
    boxSizing: 'border-box',
    position: 'relative',
    isolation: 'isolate',
    overflow: 'hidden',
    borderRadius: radius,
    borderWidth: 1,
    borderColor: rim,
    backgroundColor: fill,
    ...flatStyle,
  } as CSSProperties;
  hostStyle.borderRadius = radius;
  hostStyle.isolation = 'isolate';
  hostStyle.overflow = 'hidden';

  return (
    <div data-glass-host="" data-testid={testID} style={hostStyle}>
      <GlassLayer
        material={material === 'tinted' ? 'tinted' : 'clear'}
        tint={material === 'frosted' ? 0.85 : material === 'clear' ? 0.6 : undefined}
        blur={material === 'frosted' ? blur : 0}
        pull={material !== 'frosted'}
        swell={material !== 'frosted'}
        backdrop="body"
      />
      {children}
    </div>
  );
}
