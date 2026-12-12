import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { useLocalization, type AppLanguage } from '@/i18n';
import { radii, spacing } from '@/theme';
import { useTheme, type ThemeMode } from '@/theme/ThemeProvider';

const themeOptions: { mode: ThemeMode; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { mode: 'dark', icon: 'moon', label: 'Dark' },
  { mode: 'light', icon: 'sunny', label: 'White' },
  { mode: 'system', icon: 'phone-portrait-outline', label: 'System' },
];

export default function Settings() {
  const { colors, mode, setMode } = useTheme();
  const { language, setLanguage } = useLocalization();
  const languages: { code: AppLanguage; label: string }[] = [
    { code: 'en', label: 'English' },
    { code: 'bn', label: 'বাংলা' },
    { code: 'hi', label: 'हिन्दी' },
  ];

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
        <AppText variant="heading" style={{ marginLeft: spacing.md }}>
          Settings
        </AppText>
      </View>

      {/* Appearance */}
      <AppText
        variant="caption"
        tone="secondary"
        style={{ marginTop: spacing.xl, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 }}>
        Appearance
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        {themeOptions.map((o) => {
          const active = mode === o.mode;
          return (
            <Pressable
              key={o.mode}
              onPress={() => setMode(o.mode)}
              style={{
                flex: 1,
                alignItems: 'center',
                paddingVertical: spacing.lg,
                borderRadius: radii.lg,
                backgroundColor: active ? colors.primary : colors.surface,
                borderWidth: 1,
                borderColor: active ? colors.primary : colors.border,
              }}>
              <Ionicons name={o.icon} size={22} color={active ? colors.textOnPrimary : colors.text} />
              <AppText variant="caption" style={{ marginTop: spacing.xs, color: active ? colors.textOnPrimary : colors.text }}>
                {o.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {/* General */}
      <AppText
        variant="caption"
        tone="secondary"
        style={{ marginTop: spacing.xxl, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 }}>
        General
      </AppText>
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs }}>
          <Ionicons name="language" size={20} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyBold">Language</AppText>
            <AppText variant="caption" tone="secondary">Choose the language you want to use in My Group.</AppText>
          </View>
        </View>
        {languages.map((option) => {
          const active = language === option.code;
          return (
            <Pressable
              key={option.code}
              onPress={() => setLanguage(option.code)}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              testID={`language-${option.code}`}
              style={{
                flexDirection: 'row', alignItems: 'center', padding: spacing.md,
                backgroundColor: active ? colors.primary + '12' : colors.surface,
                borderWidth: 1, borderColor: active ? colors.primary : colors.border, borderRadius: radii.lg,
              }}>
              <AppText variant="bodyBold" style={{ flex: 1 }}>{option.label}</AppText>
              <AppText variant="caption" tone={active ? 'primary' : 'secondary'}>{active ? '✓' : ''}</AppText>
            </Pressable>
          );
        })}
        <AppText variant="tiny" tone="secondary">Language preference is saved on this device.</AppText>
      </View>

      {/* About */}
      <AppText
        variant="caption"
        tone="secondary"
        style={{ marginTop: spacing.xxl, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 1 }}>
        About
      </AppText>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radii.lg,
          padding: spacing.lg,
        }}>
        <Ionicons name="information-circle" size={20} color={colors.primary} />
        <View style={{ marginLeft: spacing.md, flex: 1 }}>
          <AppText variant="bodyBold">My Group</AppText>
          <AppText variant="caption" tone="secondary">
            Version 1.0.0 · Connect. Chat. Belong.
          </AppText>
        </View>
      </View>

      <AppText variant="tiny" tone="secondary" center style={{ marginTop: spacing.xxl, opacity: 0.8 }}>
        One App, Many Connections.
      </AppText>
    </Screen>
  );
}
