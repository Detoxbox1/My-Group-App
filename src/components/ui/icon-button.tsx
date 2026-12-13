import { Ionicons } from '@expo/vector-icons';
import { View, type ViewStyle } from 'react-native';

import { ScalePressable } from '@/components/ui/motion';
import { GlassSurface } from '@/components/ui/glass-surface';
import { useTheme } from '@/theme/ThemeProvider';

interface IconButtonProps {
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  size?: number;
  iconSize?: number;
  badge?: boolean;
  style?: ViewStyle;
  testID?: string;
}

export function IconButton({ icon, onPress, size = 42, iconSize = 20, badge, style, testID }: IconButtonProps) {
  const { colors } = useTheme();
  return (
    <ScalePressable testID={testID} onPress={onPress} accessibilityRole="button">
      <GlassSurface
        material="clear"
        style={[
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            alignItems: 'center',
            justifyContent: 'center',
          },
          style,
        ]}>
        <Ionicons name={icon} size={iconSize} color={colors.text} />
        {badge ? (
          <View
            style={{
              position: 'absolute',
              top: 8,
              right: 9,
              width: 9,
              height: 9,
              borderRadius: 5,
              backgroundColor: '#FF4757',
              borderWidth: 1.5,
              borderColor: colors.background,
            }}
          />
        ) : null}
      </GlassSurface>
    </ScalePressable>
  );
}
