import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { AppText } from '@/components/ui/text';
import { isOnline, listConversations, type ConversationRow } from '@/lib/chat';
import { myFriendCards, respondToRequest, type UserCard } from '@/lib/friends';
import { colorForId, getMyProfile, getProfile, initialsOf, type Profile } from '@/lib/profiles';
import { getSupabase as getSupabaseRaw } from '@/lib/supabase';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

interface ReqCard {
  id: string;
  userId: string;
  name: string;
  username: string;
  avatar: string | null;
}

export default function Home() {
  const { colors } = useTheme();
  const [me, setMe] = useState<Profile | null>(null);
  const [convs, setConvs] = useState<ConversationRow[]>([]);
  const [friends, setFriends] = useState<UserCard[]>([]);
  const [online, setOnline] = useState<UserCard[]>([]);
  const [requests, setRequests] = useState<ReqCard[]>([]);
  const [dialog, setDialog] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      (async () => {
        try {
          const s = getSupabaseRaw();
          const [profile, friendList, conversations] = await Promise.all([
            getMyProfile(),
            myFriendCards(),
            listConversations(),
          ]);
          if (!alive) return;
          setMe(profile);
          setFriends(friendList);
          setOnline(friendList.filter((f) => isOnline(f.last_seen_at)).slice(0, 6));
          setConvs(conversations.slice(0, 4));
          if (s) {
            const {
              data: { user },
            } = await s.auth.getUser();
            if (user) {
              const { data: reqs } = await s
                .from('friendships')
                .select('id, requester_id')
                .eq('addressee_id', user.id)
                .eq('status', 'pending')
                .order('created_at', { ascending: false })
                .limit(5);
              const cards = (
                await Promise.all(
                  (reqs ?? []).map(async (r: { id: string; requester_id: string }) => {
                    const p = await getProfile(r.requester_id);
                    return p
                      ? { id: r.id, userId: p.id, name: p.full_name, username: p.username, avatar: p.avatar_url }
                      : null;
                  })
                )
              ).filter(Boolean) as ReqCard[];
              if (alive) setRequests(cards.slice(0, 3));
            }
          }
        } catch {
          /* keep defaults */
        }
      })();
    }, 0);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, []);

  async function accept(id: string) {
    try {
      await respondToRequest(id, true);
      setRequests((prev) => prev.filter((r) => r.id !== id));
    } catch {
      /* ignore */
    }
  }

  return (
    <Screen scroll>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <Pressable style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }} onPress={() => router.push('/(main)/profile')}>
          <Avatar
            initials={initialsOf(me?.full_name ?? 'My Group')}
            color={colorForId(me?.id ?? 'me')}
            uri={me?.avatar_url ?? null}
            size={46}
          />
          <View style={{ marginLeft: spacing.md, flex: 1 }}>
            <AppText variant="tiny" tone="secondary">
              Welcome back
            </AppText>
            <AppText variant="bodyBold" numberOfLines={1}>
              {me?.full_name ?? 'My Group'}
            </AppText>
          </View>
        </Pressable>
        <IconButton
          icon="notifications-outline"
          badge
          onPress={() =>
            setDialog({
              title: 'Notifications',
              message: 'In-app notifications arrive in v1.5 — messages and friend alerts will land here.',
            })
          }
          style={{ marginRight: spacing.md }}
        />
        <IconButton icon="settings-outline" onPress={() => router.push('/(main)/profile')} />
      </View>

      {/* Quick actions */}
      <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.xl }}>
        {(
          [
            { icon: 'chatbubble-ellipses', title: 'New Chat', sub: 'Message a friend', go: '/(main)/new-chat' },
            { icon: 'people-circle', title: 'Create Group', sub: 'Start a conversation', go: '/(main)/groups' },
          ] as const
        ).map((a) => (
          <Pressable key={a.title} style={{ flex: 1 }} onPress={() => router.push(a.go)}>
            <LinearGradient
              colors={[...gradient.brand]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ borderRadius: radii.lg, padding: spacing.lg }}>
              <Ionicons name={a.icon} size={24} color="#FFFFFF" />
              <AppText variant="subtitle" tone="white" style={{ marginTop: spacing.md }}>
                {a.title}
              </AppText>
              <AppText variant="tiny" style={{ color: 'rgba(255,255,255,0.8)', marginTop: 2 }}>
                {a.sub}
              </AppText>
            </LinearGradient>
          </Pressable>
        ))}
      </View>

      {/* Stories teaser (v1.5) */}
      <SectionHeader title="Stories" badge="v1.5 preview" />
      <View
        style={{
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radii.lg,
          padding: spacing.lg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
        }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: colors.inputBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name="camera" size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="caption">Stories arrive in v1.5</AppText>
          <AppText variant="tiny" tone="secondary" style={{ marginTop: 2 }}>
            Share moments that disappear after 24 hours.
          </AppText>
        </View>
      </View>

      {/* Friend requests — real */}
      <SectionHeader
        title="Friend Requests"
        actionLabel="See all"
        onAction={() => router.push({ pathname: '/(main)/friends', params: { tab: 'requests' } })}
      />
      <View style={{ gap: spacing.sm }}>
        {requests.length === 0 ? (
          <AppText variant="caption" tone="secondary">
            No pending requests right now.
          </AppText>
        ) : (
          requests.map((r) => (
            <View
              key={r.id}
              style={{
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: radii.lg,
                padding: spacing.lg,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Avatar initials={initialsOf(r.name)} color={colorForId(r.userId)} uri={r.avatar} size={44} />
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <AppText variant="bodyBold" numberOfLines={1}>
                  {r.name}
                </AppText>
                <AppText variant="tiny" tone="secondary">
                  @{r.username}
                </AppText>
              </View>
              <Button label="Accept" small onPress={() => accept(r.id)} />
            </View>
          ))
        )}
      </View>

      {/* Recent chats — real */}
      <SectionHeader title="Recent Chats" actionLabel="See all" onAction={() => router.push('/(main)/chats')} />
      <View style={{ gap: spacing.xs }}>
        {convs.length === 0 ? (
          <AppText variant="caption" tone="secondary">
            No chats yet — start one with a friend!
          </AppText>
        ) : (
          convs.map((c) => {
            const name = c.other_full_name ?? c.title ?? 'Chat';
            return (
              <Pressable
                key={c.conversation_id}
                onPress={() =>
                  router.push({
                    pathname: '/(main)/chat/[id]',
                    params: {
                      id: c.conversation_id,
                      name,
                      avatar: c.other_avatar ?? c.avatar_url ?? '',
                      otherId: c.other_id ?? '',
                      lastSeen: c.other_last_seen ?? '',
                    },
                  })
                }
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md }}>
                <Avatar
                  initials={initialsOf(name)}
                  color={colorForId(c.other_id ?? c.conversation_id)}
                  uri={c.other_avatar ?? c.avatar_url}
                  size={50}
                  online={isOnline(c.other_last_seen)}
                />
                <View style={{ flex: 1, marginLeft: spacing.md }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <AppText variant="bodyBold" numberOfLines={1} style={{ flex: 1 }}>
                      {name}
                    </AppText>
                    <AppText variant="tiny" tone="secondary">
                      {c.last_message_at ? new Date(c.last_message_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''}
                    </AppText>
                  </View>
                  <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
                    {c.last_message ?? 'Say hello 👋'}
                  </AppText>
                </View>
                {c.unread ? <Badge count={c.unread} /> : null}
              </Pressable>
            );
          })
        )}
      </View>

      {/* Online now — real */}
      <SectionHeader title="Online Now" />
      {online.length === 0 ? (
        <AppText variant="caption" tone="secondary">
          No friends online right now.
        </AppText>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, marginTop: spacing.sm }}>
          {online.map((f) => (
            <Pressable
              key={f.id}
              style={{ width: 72, alignItems: 'center' }}
              onPress={() => router.push({ pathname: '/(main)/user/[id]', params: { id: f.id } })}>
              <Avatar initials={initialsOf(f.full_name)} color={colorForId(f.id)} uri={f.avatar_url} size={54} online />
              <AppText variant="tiny" numberOfLines={1} style={{ marginTop: 4 }}>
                {f.full_name.split(' ')[0]}
              </AppText>
            </Pressable>
          ))}
        </View>
      )}

      {/* Notifications teaser (v1.5) */}
      <SectionHeader title="Notifications" />
      <View
        style={{
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radii.lg,
          padding: spacing.lg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          marginBottom: spacing.xl,
        }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: colors.inputBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name="notifications" size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="caption">Notifications arrive in v1.5</AppText>
          <AppText variant="tiny" tone="secondary" style={{ marginTop: 2 }}>
            Message and friend alerts will show up here.
          </AppText>
        </View>
      </View>

      <Dialog
        visible={!!dialog}
        title={dialog?.title ?? ''}
        message={dialog?.message ?? ''}
        onClose={() => setDialog(null)}
      />
    </Screen>
  );
}
