import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

const features = [
  { icon: 'chatbubbles', label: 'Private Chat' },
  { icon: 'people', label: 'Groups' },
  { icon: 'sparkles', label: 'Stories & Feed' },
] as const;

export default function Welcome() {
  const { colors } = useTheme();
  return (
    <Screen scroll>
      {/* Top bar */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Image source={require('@/assets/images/logo.png')} style={{ width: 28, height: 28, borderRadius: radii.sm }} contentFit="cover" />
          <AppText variant="subtitle">My Group</AppText>
        </View>
        <IconButton icon="settings-outline" onPress={() => router.push('/(auth)/settings')} />
      </View>

      {/* Hero */}
      <View style={{ borderRadius: radii.xl, overflow: 'hidden', marginTop: spacing.lg }}>
        <Image
          source={require('@/assets/images/welcome-hero.png')}
          style={{ width: '100%', height: 300 }}
          contentFit="cover"
        />
        <LinearGradient
          colors={['transparent', colors.background]}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 }}
        />
      </View>

      {/* Brand */}
      <View style={{ alignItems: 'center', marginTop: spacing.xl }}>
        <Image
          source={require('@/assets/images/logo.png')}
          style={{ width: 76, height: 76, borderRadius: radii.lg }}
          contentFit="cover"
        />
        <AppText variant="display" style={{ marginTop: spacing.lg }}>
          My Group
        </AppText>
        <AppText variant="subtitle" tone="secondary" style={{ marginTop: spacing.xs }}>
          Connect. Chat. Belong.
        </AppText>
      </View>

      {/* Feature pills */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xl, flexWrap: 'wrap', gap: spacing.md }}>
        {features.map((f) => (
          <View
            key={f.label}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: radii.pill,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
            }}>
            <Ionicons name={f.icon} size={16} color={colors.primary} />
            <AppText variant="caption" style={{ marginLeft: spacing.sm }}>
              {f.label}
            </AppText>
          </View>
        ))}
      </View>

      {/* CTAs */}
      <View style={{ marginTop: spacing.xxxl, gap: spacing.md }}>
        <Button label="Create Account" icon="person-add" onPress={() => router.push('/(auth)/sign-up')} />
        <Button label="I already have an account" variant="ghost" onPress={() => router.push('/(auth)/sign-in')} />
      </View>

      <AppText variant="tiny" tone="secondary" center style={{ marginTop: spacing.xl, opacity: 0.8 }}>
        By continuing you agree to our{' '}
        <AppText
          variant="tiny"
          tone="primary"
          onPress={() => router.push('/legal/terms')}
          suppressHighlighting
        >
          Terms of Service
        </AppText>{' '}
        and{' '}
        <AppText
          variant="tiny"
          tone="primary"
          onPress={() => router.push('/legal/privacy')}
          suppressHighlighting
        >
          Privacy Policy
        </AppText>
      </AppText>
    </Screen>
  );
}
