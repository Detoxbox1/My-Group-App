import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { useLocalization } from '@/i18n';
import { radii, spacing, typography } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './text';

interface InputProps extends TextInputProps {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  password?: boolean;
}

export function Input({ label, icon, password, multiline, style, placeholder, ...rest }: InputProps) {
  const { colors } = useTheme();
  const { t } = useLocalization();
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ marginBottom: spacing.lg }}>
      {label ? (
        <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.sm }}>
          {label}
        </AppText>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: multiline ? 'flex-start' : 'center',
          backgroundColor: colors.inputBg,
          borderRadius: radii.md,
          borderWidth: 1,
          borderColor: colors.border,
          paddingHorizontal: spacing.lg,
          paddingVertical: multiline ? spacing.md : 0,
          height: multiline ? 110 : 52,
        }}>
        {icon ? <Ionicons name={icon} size={19} color={colors.textSecondary} style={{ marginRight: spacing.md, marginTop: multiline ? 2 : 0 }} /> : null}
        <TextInput
          placeholderTextColor={colors.textSecondary}
          secureTextEntry={password && hidden}
          placeholder={placeholder ? t(placeholder) : placeholder}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : undefined}
          style={[
            { flex: 1, color: colors.text, fontSize: typography.body.fontSize, height: multiline ? 84 : '100%' },
            style,
          ]}
          {...rest}
        />
        {password ? (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={8}>
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={19} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
