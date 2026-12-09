import { Ionicons } from '@expo/vector-icons';
import { View, type TextInputProps } from 'react-native';

import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './text';

interface SearchBarProps extends TextInputProps {
  placeholder?: string;
}

export function SearchBar({ placeholder = 'Search…' }: SearchBarProps) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.inputBg,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.lg,
        height: 46,
      }}>
      <Ionicons name="search" size={18} color={colors.textSecondary} />
      <AppText variant="body" tone="secondary" style={{ marginLeft: spacing.md }}>
        {placeholder}
      </AppText>
    </View>
  );
}
