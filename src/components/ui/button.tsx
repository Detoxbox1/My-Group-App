import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { ScalePressable } from '@/components/ui/motion';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  small?: boolean;
  style?: ViewStyle;
  testID?: string;
}

export function Button({ label, onPress, variant = 'primary', icon, disabled, small, style, testID }: ButtonProps) {
  const { colors } = useTheme();
  const height = small ? 40 : 52;

  const content = (
    <View style={styles.row}>
      {icon ? (
        <Ionicons
          name={icon}
          size={small ? 16 : 19}
          color={variant === 'ghost' || variant === 'secondary' ? colors.primary : '#FFFFFF'}
          style={styles.icon}
        />
      ) : null}
      <AppText variant={small ? 'bodyBold' : 'subtitle'} tone={variant === 'ghost' || variant === 'secondary' ? 'primary' : 'white'}>
        {label}
      </AppText>
    </View>
  );

  const base: ViewStyle = {
    height,
    borderRadius: radii.pill,
    opacity: disabled ? 0.5 : 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    ...(style ?? {}),
  };

  if (variant === 'primary') {
    return (
      <ScalePressable testID={testID} onPress={disabled ? undefined : onPress} disabled={disabled}>
        <LinearGradient
          colors={[...gradient.brand]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={base}>
          {content}
        </LinearGradient>
      </ScalePressable>
    );
  }

  const variantStyle: ViewStyle =
    variant === 'secondary'
      ? { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border }
      : variant === 'danger'
        ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.danger }
        : { backgroundColor: 'transparent' };

  return (
    <ScalePressable testID={testID} onPress={disabled ? undefined : onPress} disabled={disabled} style={[base, variantStyle]}>
      {variant === 'danger' ? (
        <AppText variant={small ? 'bodyBold' : 'subtitle'} tone="danger">
          {label}
        </AppText>
      ) : (
        content
      )}
    </ScalePressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: { marginRight: spacing.sm },
});
