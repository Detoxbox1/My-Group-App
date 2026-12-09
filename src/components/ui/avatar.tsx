import { View, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './text';

interface AvatarProps {
  initials: string;
  color: string;
  size?: number;
  online?: boolean;
  ring?: boolean;
  style?: ViewStyle;
}

export function Avatar({ initials, color, size = 48, online, ring, style }: AvatarProps) {
  const { colors } = useTheme();
  return (
    <View style={[{ width: size, height: size }, style]}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: ring ? 2.5 : 0,
          borderColor: colors.primary,
        }}>
        <AppText
          variant="bodyBold"
          tone="white"
          style={{ fontSize: size * 0.36, fontWeight: '700' }}>
          {initials}
        </AppText>
      </View>
      {online ? (
        <View
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: size * 0.28,
            height: size * 0.28,
            borderRadius: size * 0.14,
            backgroundColor: '#2ED573',
            borderWidth: 2,
            borderColor: colors.background,
          }}
        />
      ) : null}
    </View>
  );
}
