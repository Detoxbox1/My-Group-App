import { Text as RNText, type TextProps as RNTextProps, StyleSheet } from 'react-native';
import type { ReactNode } from 'react';

import { typography } from '@/theme';
import { useLocalization, translateText } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

type Variant = keyof typeof typography;
type Tone = 'text' | 'secondary' | 'primary' | 'accent' | 'white' | 'danger' | 'success' | 'warning';

export interface AppTextProps extends RNTextProps {
  variant?: Variant;
  tone?: Tone;
  center?: boolean;
}

function localizedChildren(children: ReactNode, language: 'en' | 'bn' | 'hi'): ReactNode {
  if (typeof children === 'string') {
    const trimmed = children.trim();
    if (!trimmed) return children;
    const start = children.indexOf(trimmed);
    return `${children.slice(0, start)}${translateText(language, trimmed)}${children.slice(start + trimmed.length)}`;
  }
  if (Array.isArray(children)) return children.map((child) => localizedChildren(child, language));
  return children;
}

export function AppText({ variant = 'body', tone = 'text', center, style, children, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  const { language } = useLocalization();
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
    >
      {localizedChildren(children, language)}
    </RNText>
  );
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
