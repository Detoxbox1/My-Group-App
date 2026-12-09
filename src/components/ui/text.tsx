import { Text as RNText, type TextProps as RNTextProps, StyleSheet } from 'react-native';

import { typography } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

type Variant = keyof typeof typography;
type Tone = 'text' | 'secondary' | 'primary' | 'accent' | 'white' | 'danger' | 'success' | 'warning';

export interface AppTextProps extends RNTextProps {
  variant?: Variant;
  tone?: Tone;
  center?: boolean;
}

export function AppText({ variant = 'body', tone = 'text', center, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  const toneColor =
    tone === 'text'
      ? colors.text
      : tone === 'secondary'
        ? colors.textSecondary
        : tone === 'white'
          ? '#FFFFFF'
          : colors[tone];
  return (
    <RNText
      style={[typography[variant], { color: toneColor }, center && styles.center, style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
