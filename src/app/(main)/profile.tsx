import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { AppText } from '@/components/ui/text';
import { me } from '@/data/mock';
import { gradient, radii, spacing } from '@/theme';
import { useTheme, type ThemeMode } from '@/theme/ThemeProvider';

const menu: { icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { icon: 'person-circle-outline', label: 'Account Settings' },
  { icon: 'lock-closed-outline', label: 'Privacy Settings' },
  { icon: 'notifications-outline', label: 'Notification Settings' },
  { icon: 'shield-checkmark-outline', label: 'Security Settings' },
  { icon: 'ban-outline', label: 'Blocked Users' },
  { icon: 'help-circle-outline', label: 'Help & Support' },
];

const modes: { key: ThemeMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'dark', label: 'Dark', icon: 'moon' },
  { key: 'light', label: 'Light', icon: 'sunny' },
  { key: 'system', label: 'System', icon: 'phone-portrait-outline' },
];

export default function Profile() {
  const { colors, mode, setMode } = useTheme();
  return (
    <Screen scroll padded={false}>
      {/* Cover */}
      <LinearGradient
        colors={[...gradient.brand]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ height: 130, paddingTop: spacing.lg }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: spacing.xl }}>
          <Pressable
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: 'rgba(255,255,255,0.2)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Ionicons name="camera-outline" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </LinearGradient>

      <View style={{ paddingHorizontal: spacing.xl }}>
        {/* Identity */}
        <View style={{ alignItems: 'center', marginTop: -46 }}>
          <View
            style={{
              borderRadius: 999,
              borderWidth: 4,
              borderColor: colors.background,
            }}>
            <Avatar initials={me.initials} color={me.color} size={88} online />
          </View>
          <AppText variant="heading" style={{ marginTop: spacing.md }}>
            {me.name}
          </AppText>
          <AppText variant="caption" tone="secondary">
            @{me.username}
          </AppText>
          <AppText variant="caption" center style={{ marginTop: spacing.sm, maxWidth: 320 }}>
            Building My Group — one app, many connections. 🚀
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm }}>
            <Ionicons name="calendar-outline" size={13} color={colors.textSecondary} />
            <AppText variant="tiny" tone="secondary" style={{ marginLeft: 6 }}>
              Joined December 2026
            </AppText>
          </View>
        </View>

        {/* Stats */}
        <Card style={{ flexDirection: 'row', marginTop: spacing.xl }}>
          {[
            { label: 'Friends', value: '128' },
            { label: 'Groups', value: '6' },
            { label: 'Posts', value: '24' },
          ].map((s, i) => (
            <View key={s.label} style={{ flex: 1, alignItems: 'center', borderRightWidth: i < 2 ? 1 : 0, borderRightColor: colors.border }}>
              <AppText variant="heading" tone="primary">
                {s.value}
              </AppText>
              <AppText variant="tiny" tone="secondary">
                {s.label}
              </AppText>
            </View>
          ))}
        </Card>

        {/* Actions */}
        <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg }}>
          <View style={{ flex: 1 }}>
            <Button label="Edit Profile" icon="create-outline" small />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Share Profile" icon="share-social-outline" variant="secondary" small />
          </View>
        </View>

        {/* Appearance */}
        <SectionHeader title="Appearance" />
        <Card>
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: colors.inputBg,
              borderRadius: radii.pill,
              padding: 4,
              gap: 4,
            }}>
            {modes.map((m) => {
              const active = mode === m.key;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => setMode(m.key)}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingVertical: spacing.md,
                    borderRadius: radii.pill,
                    backgroundColor: active ? colors.primary : 'transparent',
                    gap: 6,
                  }}>
                  <Ionicons name={m.icon} size={15} color={active ? '#FFFFFF' : colors.textSecondary} />
                  <AppText variant="caption" tone={active ? 'white' : 'secondary'}>
                    {m.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Settings menu */}
        <SectionHeader title="Settings" />
        <Card padded={false}>
          {menu.map((m, i) => (
            <Pressable
              key={m.label}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                padding: spacing.lg,
                borderTopWidth: i > 0 ? 1 : 0,
                borderTopColor: colors.border,
              }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: colors.inputBg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Ionicons name={m.icon} size={17} color={colors.primary} />
              </View>
              <AppText variant="body" style={{ flex: 1, marginLeft: spacing.md }}>
                {m.label}
              </AppText>
              <Ionicons name="chevron-forward" size={17} color={colors.textSecondary} />
            </Pressable>
          ))}
        </Card>

        <View style={{ marginTop: spacing.xl, marginBottom: spacing.xxxl }}>
          <Button label="Log Out" variant="danger" icon="log-out-outline" onPress={() => router.replace('/(auth)/welcome')} />
        </View>
      </View>
    </Screen>
  );
}
