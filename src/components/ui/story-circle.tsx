import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';

import { ScalePressable } from '@/components/ui/motion';
import type { MockUser } from '@/data/mock';
import { gradient, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { Avatar } from './avatar';
import { AppText } from './text';

interface StoryCircleProps {
  user: MockUser;
  hasNew?: boolean;
  mine?: boolean;
  onPress?: () => void;
}

export function StoryCircle({ user, hasNew, mine, onPress }: StoryCircleProps) {
  const { colors } = useTheme();
  const inner = (
    <View style={{ alignItems: 'center', marginRight: spacing.lg, width: 68 }}>
      <View style={{ padding: 3, borderRadius: 999 }}>
        {hasNew ? (
          <LinearGradient
            colors={[...gradient.brand]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ padding: 2.5, borderRadius: 999 }}>
            <Avatar initials={user.initials} color={user.color} size={58} />
          </LinearGradient>
        ) : (
          <View style={{ padding: 2.5, borderRadius: 999, borderWidth: 2, borderColor: colors.border }}>
            <Avatar initials={user.initials} color={user.color} size={58} />
          </View>
        )}
        {mine ? (
          <View
            style={{
              position: 'absolute',
              right: 0,
              bottom: 0,
              width: 22,
              height: 22,
              borderRadius: 11,
              backgroundColor: colors.primary,
              borderWidth: 2,
              borderColor: colors.background,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <AppText variant="tiny" tone="white" style={{ fontWeight: '700', lineHeight: 14 }}>
              +
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText variant="tiny" tone="secondary" numberOfLines={1} style={{ marginTop: 4, maxWidth: 64 }}>
        {mine ? 'Your Story' : user.name.split(' ')[0]}
      </AppText>
    </View>
  );
  return onPress ? <ScalePressable onPress={onPress}>{inner}</ScalePressable> : inner;
}
