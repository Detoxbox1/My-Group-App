/**
 * Feed home (mockup A1) — stories ring row, weekly activity digest card,
 * then the chronological post feed (friends + follows). Route stays /home.
 */
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { router, useFocusEffect } from 'expo-router';

import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { PostCard } from '@/components/post-card';
import { StoriesRail } from '@/components/stories-rail';
import { NotificationBell } from '@/components/notification-bell';
import { useAuth } from '@/auth/AuthProvider';
import {
  avatarColor,
  endPoll,
  fetchFeed,
  fetchStories,
  initialsOf,
  likePost,
  unlikePost,
  votePoll,
  type FeedPost,
  type StoryRow,
} from '@/lib/feed';
import { getSupabase } from '@/lib/supabase';

export default function FeedHome() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const user = session?.user;
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [stories, setStories] = useState<StoryRow[]>([]);
  const [me, setMe] = useState<{ full_name: string; username: string; avatar_url: string | null } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [feed, storyRows] = await Promise.all([fetchFeed(30, 0), fetchStories()]);
      setPosts(feed);
      setStories(storyRows);
      const s = getSupabase();
      if (s && user) {
        const { data } = await s
          .from('profiles')
          .select('full_name, username, avatar_url')
          .eq('id', user.id)
          .maybeSingle();
        if (data) setMe(data);
      }
    } catch {
      /* keep last state */
    } finally {
      setLoading(false);
    }
  }, [user]);

  // reload whenever the feed regains focus (returning from compose, etc.)
  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(load, 150);
      return () => clearTimeout(t);
    }, [load]),
  );

  const onLike = async (p: FeedPost) => {
    // optimistic flip
    setPosts((cur) =>
      cur.map((x) =>
        x.id === p.id
          ? { ...x, liked_by_me: !x.liked_by_me, like_count: x.like_count + (x.liked_by_me ? -1 : 1) }
          : x,
      ),
    );
    try {
      if (p.liked_by_me) await unlikePost(p.id);
      else await likePost(p.id);
    } catch {
      /* snap back */
      setPosts((cur) => cur.map((x) => (x.id === p.id ? p : x)));
    }
  };

  const onVote = async (p: FeedPost, optionIndex: number) => {
    if (!p.poll) return;
    const poll = { ...p.poll };
    try {
      await votePoll(poll.id, optionIndex);
    } catch {
      return;
    }
    setPosts((cur) => cur.map((x) => (x.id === p.id ? { ...x, poll: { ...poll } } : x)));
    load(); // refresh counts from the server
  };

  return (
    <Screen scroll padded={false} edges={['top']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.sm,
          paddingBottom: spacing.xs,
          gap: spacing.lg,
        }}>
        <AppText variant="title" style={{ flex: 1 }}>
          My Group
        </AppText>
        <NotificationBell />
        <Pressable testID="feed-compose" onPress={() => router.push('/compose')} hitSlop={8}>
          <Ionicons name="create-outline" size={23} color={colors.text} />
        </Pressable>
        <Pressable testID="feed-search" onPress={() => router.push('/discover')} hitSlop={8}>
          <Ionicons name="search" size={22} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => router.push('/profile')} hitSlop={8}>
          <Avatar
            initials={initialsOf(me?.full_name ?? '', me?.username ?? '')}
            color={avatarColor(user?.id ?? 'me')}
            uri={me?.avatar_url}
            size={30}
          />
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
        <StoriesRail
          stories={stories}
          myName={me?.full_name ?? ''}
          myUsername={me?.username ?? ''}
          myAvatar={me?.avatar_url ?? null}
          onAdd={() => router.push('/story/create')}
          onOpen={(authorId) => router.push({ pathname: '/story/[id]', params: { id: authorId } })}
        />
      </ScrollView>

      <View style={{ paddingHorizontal: spacing.xl }}>
        <Pressable testID="digest-card" onPress={() => router.push('/activity')}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md }}>
            <Ionicons name="flash" size={20} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyBold">This week</AppText>
              <AppText variant="caption" tone="secondary">
                Reactions, comments and new followers — tap for activity
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
          </Card>
        </Pressable>

        {loading ? (
          <AppText tone="secondary" center style={{ marginTop: spacing.xxl }}>
            Loading your feed…
          </AppText>
        ) : posts.length === 0 ? (
          <Card style={{ marginTop: spacing.lg }}>
            <AppText variant="bodyBold" center>
              Nothing here yet
            </AppText>
            <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.sm }}>
              Follow people or add friends — their posts will show up here.
            </AppText>
          </Card>
        ) : (
          posts.map((p) => (
            <PostCard
              key={p.id}
              post={p}
              myId={user?.id}
              onLike={() => onLike(p)}
              onComment={() => router.push({ pathname: '/post/[id]', params: { id: p.id } })}
              onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id } })}
              onAuthor={() => router.push({ pathname: '/user/[id]', params: { id: p.author_id } })}
              onVote={(i) => onVote(p, i)}
              onEndPoll={async () => {
                if (!p.poll) return;
                try {
                  await endPoll(p.poll.id);
                  load();
                } catch {
                  /* ignore */
                }
              }}
            />
          ))
        )}
      </View>

    </Screen>
  );
}
