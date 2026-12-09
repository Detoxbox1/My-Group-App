import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { blockUser } from '@/lib/profiles';
import { colorForId, getFriendCount, getProfile, initialsOf, joinedLabel, type Profile } from '@/lib/profiles';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

function isOnline(lastSeen: string): boolean {
  return Date.now() - new Date(lastSeen).getTime() < 5 * 60 * 1000;
}

export default function UserProfile() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [friendCount, setFriendCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const p = await getProfile(String(id));
        setProfile(p);
        if (p) setFriendCount(await getFriendCount(p.id));
      } catch {
        setProfile(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  async function handleBlock() {
    if (!profile || blocked) return;
    setNote('');
    try {
      await blockUser(profile.id);
      setBlocked(true);
      setNote(`${profile.full_name} is blocked. You can unblock them later in Settings → Blocked Users.`);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not block right now.');
    }
  }

  if (loading) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      </Screen>
    );
  }

  if (!profile) {
    return (
      <Screen>
        <View style={{ flexDirection: 'row', marginTop: spacing.lg }}>
          <IconButton icon="arrow-back" onPress={() => router.back()} />
        </View>
        <View style={{ alignItems: 'center', marginTop: spacing.xxxl }}>
          <Ionicons name="person-remove-outline" size={48} color={colors.textSecondary} />
          <AppText variant="heading" style={{ marginTop: spacing.lg }}>
            User not found
          </AppText>
          <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.sm }}>
            This profile doesn’t exist or isn’t visible.
          </AppText>
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll padded={false}>
      {/* Cover */}
      <View style={{ height: 130 }}>
        {profile.cover_url ? (
          <Image source={{ uri: profile.cover_url }} style={{ width: '100%', height: 130 }} contentFit="cover" />
        ) : (
          <LinearGradient
            colors={[...gradient.brand]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ width: '100%', height: 130, paddingTop: spacing.lg }}>
            <View style={{ flexDirection: 'row', paddingHorizontal: spacing.xl }}>
              <IconButton icon="arrow-back" onPress={() => router.back()} />
            </View>
          </LinearGradient>
        )}
        {profile.cover_url ? (
          <View style={{ position: 'absolute', top: spacing.lg, left: spacing.xl }}>
            <IconButton icon="arrow-back" onPress={() => router.back()} />
          </View>
        ) : null}
      </View>

      <View style={{ paddingHorizontal: spacing.xl }}>
        {/* Identity */}
        <View style={{ alignItems: 'center', marginTop: -46 }}>
          <View style={{ borderRadius: 999, borderWidth: 4, borderColor: colors.background }}>
            <Avatar
              initials={initialsOf(profile.full_name)}
              color={colorForId(profile.id)}
              uri={profile.avatar_url}
              size={88}
              online={isOnline(profile.last_seen_at)}
            />
          </View>
          <AppText variant="heading" style={{ marginTop: spacing.md }}>
            {profile.full_name}
          </AppText>
          <AppText variant="caption" tone="primary">
            @{profile.username}
          </AppText>
          {profile.bio ? (
            <AppText variant="caption" center style={{ marginTop: spacing.sm, maxWidth: 320 }}>
              {profile.bio}
            </AppText>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm }}>
            <Ionicons name="calendar-outline" size={13} color={colors.textSecondary} />
            <AppText variant="tiny" tone="secondary" style={{ marginLeft: 6 }}>
              {joinedLabel(profile.created_at)}
            </AppText>
          </View>
        </View>

        {/* Stats */}
        <Card style={{ flexDirection: 'row', marginTop: spacing.xl }}>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <AppText variant="heading" tone="primary">
              {friendCount}
            </AppText>
            <AppText variant="tiny" tone="secondary">
              Friends
            </AppText>
          </View>
          <View style={{ flex: 1, alignItems: 'center', borderLeftWidth: 1, borderLeftColor: colors.border }}>
            <AppText variant="heading" tone="primary">
              {isOnline(profile.last_seen_at) ? 'Online' : 'Offline'}
            </AppText>
            <AppText variant="tiny" tone="secondary">
              Status
            </AppText>
          </View>
        </Card>

        {/* Actions */}
        <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg }}>
          <View style={{ flex: 1 }}>
            <Button
              label="Message"
              icon="chatbubble-outline"
              small
              onPress={() => setNote('Private chat lands in Phase 4 — very soon!')}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              label="Unfriend"
              icon="person-remove-outline"
              variant="secondary"
              small
              onPress={() => setNote('The friends system arrives in Phase 3B — this will work then.')}
            />
          </View>
        </View>

        {note ? (
          <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.lg }}>
            {note}
          </AppText>
        ) : null}

        {/* Block */}
        {!blocked ? (
          <Pressable onPress={handleBlock} style={{ alignSelf: 'center', marginTop: spacing.xxl, padding: spacing.sm }}>
            <AppText variant="caption" tone="danger">
              Block user
            </AppText>
          </Pressable>
        ) : (
          <AppText variant="caption" tone="danger" center style={{ marginTop: spacing.xxl }}>
            User blocked.
          </AppText>
        )}
      </View>
    </Screen>
  );
}
