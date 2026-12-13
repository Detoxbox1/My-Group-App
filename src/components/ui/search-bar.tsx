import { Ionicons } from '@expo/vector-icons';
import { TextInput, type TextInputProps } from 'react-native';

import { GlassSurface } from '@/components/ui/glass-surface';
import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

interface SearchBarProps extends TextInputProps {
  placeholder?: string;
}

export function SearchBar({ placeholder = 'Search…', style, ...rest }: SearchBarProps) {
  const { colors } = useTheme();
  return (
    <GlassSurface
      material="frosted"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: radii.pill,
        paddingHorizontal: spacing.lg,
        height: 46,
      }}>
      <Ionicons name="search" size={18} color={colors.textSecondary} />
      <TextInput
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        style={[{ marginLeft: spacing.md, flex: 1, color: colors.text, fontSize: 15 }, style]}
        {...rest}
      />
    </GlassSurface>
  );
}
