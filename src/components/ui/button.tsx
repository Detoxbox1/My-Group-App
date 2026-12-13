import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { ScalePressable } from '@/components/ui/motion';
import { GlassSurface, type GlassMaterial } from '@/components/ui/glass-surface';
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
  const isTinted = variant === 'primary';
  const material: GlassMaterial = variant === 'primary' ? 'tinted' : variant === 'danger' ? 'danger' : variant === 'secondary' ? 'frosted' : 'clear';
  const textTone = variant === 'ghost' || variant === 'secondary' ? 'primary' : variant === 'danger' ? 'danger' : 'white';
  const base: ViewStyle = {
    height,
    borderRadius: radii.pill,
    opacity: disabled ? 0.5 : 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    ...(style ?? {}),
  };

  return (
    <ScalePressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}>
      <GlassSurface material={material} style={base}>
        {isTinted && Platform.OS !== 'web' ? (
          <LinearGradient
            pointerEvents="none"
            colors={[...gradient.brand]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View style={styles.row}>
          {icon ? (
            <Ionicons
              name={icon}
              size={small ? 16 : 19}
              color={variant === 'ghost' || variant === 'secondary' ? colors.primary : variant === 'danger' ? colors.danger : '#FFFFFF'}
              style={styles.icon}
            />
          ) : null}
          <AppText variant={small ? 'bodyBold' : 'subtitle'} tone={textTone}>
            {label}
          </AppText>
        </View>
      </GlassSurface>
    </ScalePressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: { marginRight: spacing.sm },
});
