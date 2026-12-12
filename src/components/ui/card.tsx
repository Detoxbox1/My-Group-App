import { type ReactNode } from 'react';
import { type ViewStyle } from 'react-native';

import { FadeInView } from '@/components/ui/motion';
import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

interface CardProps {
  children: ReactNode;
  style?: ViewStyle;
  padded?: boolean;
  testID?: string;
}

export function Card({ children, style, padded = true, testID }: CardProps) {
  const { colors } = useTheme();
  return (
    <FadeInView
      testID={testID}
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radii.lg,
          borderWidth: 1,
          borderColor: colors.border,
          padding: padded ? spacing.lg : 0,
        },
        style,
      ]}>
      {children}
    </FadeInView>
  );
}
