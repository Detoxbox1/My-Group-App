import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Share, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { AppText } from '@/components/ui/text';
import { useAuth } from '@/auth/AuthProvider';
import { me } from '@/data/mock';
import { pickImage, uploadProfileImage } from '@/lib/media';
import {
  colorForId,
  getFriendCount,
  getMyProfile,
  initialsOf,
  joinedLabel,
  updateProfile,
  type Profile as ProfileData,
} from '@/lib/profiles';
import { gradient, radii, spacing } from '@/theme';
import { useTheme, type ThemeMode } from '@/theme/ThemeProvider';

const menu: { icon: keyof typeof Ionicons.glyphMap; label: string; route?: string }[] = [
  { icon: 'person-circle-outline', label: 'Account Settings' },
  { icon: 'lock-closed-outline', label: 'Privacy Settings', route: '/(main)/privacy' },
  { icon: 'notifications-outline', label: 'Notification Settings' },
  { icon: 'shield-checkmark-outline', label: 'Security Settings' },
  { icon: 'ban-outline', label: 'Blocked Users', route: '/(main)/friends?tab=blocked' },
  { icon: 'help-circle-outline', label: 'Help & Support' },
];

const modes: { key: ThemeMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'dark', label: 'Dark', icon: 'moon' },
  { key: 'light', label: 'Light', icon: 'sunny' },
  { key: 'system', label: 'System', icon: 'phone-portrait-outline' },
];

export default function Profile() {
  const { colors, mode, setMode } = useTheme();
  const { demo } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [friendCount, setFriendCount] = useState(0);
  const [loadingCover, setLoadingCover] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (demo) return;
      let alive = true;
      (async () => {
        try {
          const p = await getMyProfile();
          if (!alive) return;
          setProfile(p);
          if (p) {
            const n = await getFriendCount(p.id);
            if (alive) setFriendCount(n);
          }
        } catch {
          /* keep last known data */
        }
      })();
      return () => {
        alive = false;
      };
    }, [demo])
  );

  async function changeCover() {
    try {
      const picked = await pickImage();
      if (!picked) return;
      setLoadingCover(true);
      const url = await uploadProfileImage('cover', picked);
      await updateProfile({ cover_url: url });
      setProfile((p) => (p ? { ...p, cover_url: url } : p));
    } catch {
      /* silent — cover stays as-is */
    } finally {
      setLoadingCover(false);
    }
  }

  const name = profile?.full_name ?? (demo ? me.name : '…');
  const username = profile?.username ?? (demo ? me.username : '…');
  const bio = profile?.bio || (demo ? 'Building My Group — one app, many connections. 🚀' : 'No bio yet — tap Edit Profile to add one.');
  const joined = profile ? joinedLabel(profile.created_at) : demo ? 'Joined December 2026' : '';

  return (
    <Screen scroll padded={false}>
      {/* Cover */}
      <LinearGradient
        colors={profile?.cover_url ? ['transparent', 'transparent'] : [...gradient.brand]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ height: 130, paddingTop: spacing.lg }}>
        {profile?.cover_url ? (
          <Image source={{ uri: profile.cover_url }} style={{ width: '100%', height: 130, position: 'absolute' }} contentFit="cover" />
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: spacing.xl }}>
          <Pressable
            onPress={changeCover}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: 'rgba(255,255,255,0.2)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {loadingCover ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="camera-outline" size={18} color="#FFFFFF" />
            )}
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
            <Avatar
              initials={demo ? me.initials : initialsOf(name)}
              color={demo ? me.color : colorForId(profile?.id ?? 'me')}
              uri={profile?.avatar_url}
              size={88}
              online
            />
          </View>
          <AppText variant="heading" style={{ marginTop: spacing.md }}>
            {name}
          </AppText>
          <AppText variant="caption" tone="secondary">
            @{username}
          </AppText>
          <AppText variant="caption" center style={{ marginTop: spacing.sm, maxWidth: 320 }}>
            {bio}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm }}>
            <Ionicons name="calendar-outline" size={13} color={colors.textSecondary} />
            <AppText variant="tiny" tone="secondary" style={{ marginLeft: 6 }}>
              {joined}
            </AppText>
          </View>
        </View>

        {/* Stats */}
        <Card style={{ flexDirection: 'row', marginTop: spacing.xl }}>
          {[
            { label: 'Friends', value: demo ? '128' : String(friendCount) },
            { label: 'Groups', value: '—' },
            { label: 'Posts', value: '—' },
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
            <Button label="Edit Profile" icon="create-outline" small onPress={() => router.push('/(main)/edit-profile')} />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label="Share Profile"
              icon="share-social-outline"
              variant="secondary"
              small
              onPress={async () => {
                try {
                  await Share.share({ message: `My Group — @${username} · Connect. Chat. Belong.` });
                } catch {
                  /* sharing dismissed */
                }
              }}
            />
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
              onPress={m.route ? () => router.push(m.route as never) : undefined}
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
