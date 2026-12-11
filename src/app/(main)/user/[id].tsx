import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import {
  cancelRequest,
  getProfileCard,
  getRelationship,
  mutualFriendsCount,
  removeFriend,
  reportUser,
  respondToRequest,
  sendFriendRequest,
  type ProfileCard,
  type Relationship,
} from '@/lib/friends';
import { startPrivateChat } from '@/lib/chat';
import { follow, followStats, isFollowing, unfollow } from '@/lib/feed';
import { blockUser, colorForId, initialsOf, joinedLabel } from '@/lib/profiles';
import { gradient, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

function isOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 5 * 60 * 1000;
}

export default function UserProfile() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready } = useAuth();
  const [profile, setProfile] = useState<ProfileCard | null>(null);
  const [relationship, setRelationship] = useState<Relationship>({ state: 'none' });
  const [mutual, setMutual] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [reported, setReported] = useState(false);
  const [following, setFollowing] = useState(false);
  const [stats, setStats] = useState({ followers: 0, following: 0, posts: 0 });

  async function refresh(targetId: string) {
    const [card, rel, fol, st] = await Promise.all([
      getProfileCard(targetId),
      getRelationship(targetId),
      isFollowing(targetId),
      followStats(targetId),
    ]);
    setProfile(card);
    setRelationship(rel);
    setFollowing(fol);
    setStats(st);
    if (card) setMutual(await mutualFriendsCount(targetId));
    return { card, rel };
  }

  useEffect(() => {
    // wait for the auth session — deep links can mount before it restores
    if (!ready || !session) return;
    (async () => {
      try {
        await refresh(String(id));
      } catch {
        setProfile(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [id, ready, session]);

  async function act(fn: () => Promise<void>, message?: string) {
    setNote('');
    setBusy(true);
    try {
      await fn();
      await refresh(String(id));
      if (message) setNote(message);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function openChat() {
    if (!profile) return;
    setNote('');
    setBusy(true);
    try {
      const convId = await startPrivateChat(profile.id);
      router.push({
        pathname: '/(main)/chat/[id]',
        params: {
          id: convId,
          name: profile.full_name,
          avatar: profile.avatar_url ?? '',
          otherId: profile.id,
          lastSeen: profile.last_seen_at ?? '',
        },
      });
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not open the chat.');
    } finally {
      setBusy(false);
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
            {blocked ? 'User blocked' : 'This profile is private'}
          </AppText>
          <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.sm, maxWidth: 280 }}>
            {blocked
              ? 'You blocked this person. Manage them in Friends → Blocked.'
              : 'This profile doesn’t exist or isn’t visible to you.'}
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
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, gap: spacing.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="calendar-outline" size={13} color={colors.textSecondary} />
              <AppText variant="tiny" tone="secondary" style={{ marginLeft: 6 }}>
                {joinedLabel(profile.created_at)}
              </AppText>
            </View>
            {mutual > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="people-outline" size={13} color={colors.textSecondary} />
                <AppText variant="tiny" tone="secondary" style={{ marginLeft: 6 }}>
                  {mutual} mutual {mutual === 1 ? 'friend' : 'friends'}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>

        {/* Stats — followers / following / posts (E1) */}
        <Card style={{ flexDirection: 'row', marginTop: spacing.xl }}>
          <Pressable
            testID="stat-followers"
            style={{ flex: 1, alignItems: 'center' }}
            onPress={() => router.push({ pathname: '/(main)/followers/[id]', params: { id: profile.id, tab: 'followers' } })}>
            <AppText variant="heading" tone="primary">
              {stats.followers}
            </AppText>
            <AppText variant="tiny" tone="secondary">
              Followers
            </AppText>
          </Pressable>
          <Pressable
            testID="stat-following"
            style={{ flex: 1, alignItems: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderLeftColor: colors.border, borderRightColor: colors.border }}
            onPress={() => router.push({ pathname: '/(main)/followers/[id]', params: { id: profile.id, tab: 'following' } })}>
            <AppText variant="heading" tone="primary">
              {stats.following}
            </AppText>
            <AppText variant="tiny" tone="secondary">
              Following
            </AppText>
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <AppText variant="heading" tone="primary">
              {stats.posts}
            </AppText>
            <AppText variant="tiny" tone="secondary">
              Posts
            </AppText>
          </View>
        </Card>

        {/* Actions — relationship-aware */}
        <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg }}>
          {relationship.state === 'friends' ? (
            <>
              <View style={{ flex: 1 }}>
                <Button
                  label="Message"
                  icon="chatbubble-outline"
                  small
                  disabled={busy}
                  onPress={openChat}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Unfriend"
                  icon="person-remove-outline"
                  variant="secondary"
                  small
                  disabled={busy}
                  onPress={() => act(() => removeFriend(profile.id), 'Friend removed.')}
                />
              </View>
            </>
          ) : relationship.state === 'outgoing' ? (
            <View style={{ flex: 1 }}>
              <Button
                label="Cancel friend request"
                icon="close-circle-outline"
                variant="secondary"
                small
                disabled={busy}
                onPress={() => act(() => cancelRequest(relationship.requestId), 'Request cancelled.')}
              />
            </View>
          ) : relationship.state === 'incoming' ? (
            <>
              <View style={{ flex: 1 }}>
                <Button
                  label="Accept"
                  icon="checkmark-circle-outline"
                  small
                  disabled={busy}
                  onPress={() => act(() => respondToRequest(relationship.requestId, true), 'You are now friends!')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Decline"
                  icon="close-circle-outline"
                  variant="secondary"
                  small
                  disabled={busy}
                  onPress={() => act(() => respondToRequest(relationship.requestId, false), 'Request declined.')}
                />
              </View>
            </>
          ) : relationship.state === 'blocked_by_me' ? (
            <View style={{ flex: 1 }}>
              <Button label="Unblock" icon="lock-open-outline" variant="secondary" small disabled={busy} onPress={() => setNote('Manage blocks in Friends → Blocked.')} />
            </View>
          ) : (
            <>
              <View style={{ flex: 1 }}>
                <Button
                  label={following ? 'Following' : 'Follow'}
                  icon={following ? 'checkmark-circle-outline' : 'person-add-outline'}
                  variant={following ? 'secondary' : 'primary'}
                  small
                  disabled={busy}
                  onPress={() =>
                    act(async () => {
                      if (following) await unfollow(profile.id);
                      else await follow(profile.id);
                    }, following ? 'Unfollowed.' : 'Following!')
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Add Friend"
                  icon="people-outline"
                  variant="secondary"
                  small
                  disabled={busy}
                  onPress={() => act(() => sendFriendRequest(profile.id).then(() => undefined), 'Friend request sent!')}
                />
              </View>
            </>
          )}
        </View>

        {note ? (
          <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.lg }}>
            {note}
          </AppText>
        ) : null}

        {/* Block / Report */}
        {relationship.state !== 'blocked_by_me' && !blocked ? (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.xxl, marginTop: spacing.xxl }}>
            <Pressable
              onPress={() =>
                act(async () => {
                  await blockUser(profile.id);
                  setBlocked(true);
                }, `${profile.full_name} is blocked.`)
              }
              style={{ padding: spacing.sm }}>
              <AppText variant="caption" tone="danger">
                Block user
              </AppText>
            </Pressable>
            <Pressable
              onPress={() =>
                act(async () => {
                  await reportUser(profile.id, 'inappropriate', 'Reported from user profile.');
                  setReported(true);
                }, 'Report sent. Our team will review it.')
              }
              style={{ padding: spacing.sm }}>
              <AppText variant="caption" tone={reported ? 'secondary' : 'danger'}>
                {reported ? 'Reported ✓' : 'Report user'}
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
