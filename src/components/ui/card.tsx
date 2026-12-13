import { type ReactNode } from 'react';
import { type ViewStyle } from 'react-native';

import { FadeInView } from '@/components/ui/motion';
import { radii, spacing } from '@/theme';
import { GlassSurface } from '@/components/ui/glass-surface';

interface CardProps {
  children: ReactNode;
  style?: ViewStyle;
  padded?: boolean;
  testID?: string;
}

export function Card({ children, style, padded = true, testID }: CardProps) {
  return (
    <FadeInView testID={testID}>
      <GlassSurface
        material="frosted"
        style={[
          {
            borderRadius: radii.lg,
            padding: padded ? spacing.lg : 0,
          },
          style,
        ]}>
        {children}
      </GlassSurface>
    </FadeInView>
  );
}
