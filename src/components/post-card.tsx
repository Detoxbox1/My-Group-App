/**
 * PostCard — feed post (mockup A1/B3): author row, text, photo, poll,
 * reaction/comment/share actions. Reactions = ❤️ consistent with chat.
 */
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { GlassSurface } from '@/components/ui/glass-surface';

import { Avatar } from '@/components/ui/avatar';
import { VideoSurface } from '@/components/media/video-surface';
import { AppText } from '@/components/ui/text';
import { PollCard } from '@/components/poll-card';
import {
  avatarColor,
  initialsOf,
  relTime,
  type FeedPost,
} from '@/lib/feed';

interface PostCardProps {
  post: FeedPost;
  onPress?: () => void;
  onLike?: () => void;
  onComment?: () => void;
  onAuthor?: () => void;
  onVote?: (optionIndex: number) => void;
  onEndPoll?: () => void;
  myId?: string;
}

export function PostCard({ post, onPress, onLike, onComment, onAuthor, onVote, onEndPoll, myId }: PostCardProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID="post-card"
      onPress={onPress}
      style={{ marginBottom: spacing.md }}>
      <GlassSurface
        material="frosted"
        style={{ borderRadius: radii.lg, padding: spacing.lg }}>
      <Pressable onPress={onAuthor} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar
          initials={initialsOf(post.full_name, post.username)}
          color={avatarColor(post.author_id)}
          uri={post.avatar_url}
          size={38}
        />
        <View>
          <AppText variant="bodyBold">{post.full_name || post.username}</AppText>
          <AppText variant="caption" tone="secondary">
            {relTime(post.created_at)} · {post.audience === 'friends' ? 'Friends' : 'Friends & followers'}
          </AppText>
        </View>
      </Pressable>

      {post.content ? (
        <AppText variant="body" style={{ marginTop: spacing.md, lineHeight: 21 }}>
          {post.content}
        </AppText>
      ) : null}

      {post.media_url ? (
        post.media_type === 'video' ? (
          <VideoSurface
            uri={post.media_url}
            style={{
              width: '100%',
              height: 220,
              borderRadius: radii.lg,
              marginTop: spacing.md,
              backgroundColor: colors.surfaceAlt,
            }}
            contentFit="cover"
            autoPlay
            loop
            muted
            testID="post-video-player"
          />
        ) : (
          <Image
            source={{ uri: post.media_url }}
            style={{
              width: '100%',
              height: 200,
              borderRadius: radii.lg,
              marginTop: spacing.md,
              backgroundColor: colors.surfaceAlt,
            }}
            contentFit="cover"
          />
        )
      ) : null}

      {post.poll ? (
        <View style={{ marginTop: spacing.md }}>
          <PollCard
            poll={post.poll}
            onVote={onVote}
            onEnd={onEndPoll}
            isAuthor={post.author_id === myId}
          />
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.xxl, marginTop: spacing.md, alignItems: 'center' }}>
        <Pressable
          testID="like-btn"
          onPress={onLike}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons
            name={post.liked_by_me ? 'heart' : 'heart-outline'}
            size={20}
            color={post.liked_by_me ? '#FF6B9D' : colors.textSecondary}
          />
          <AppText variant="bodyBold" tone={post.liked_by_me ? 'accent' : 'secondary'}>
            {post.like_count}
          </AppText>
        </Pressable>
        <Pressable
          testID="comment-btn"
          onPress={onComment}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="chatbubble-outline" size={18} color={colors.textSecondary} />
          <AppText variant="bodyBold" tone="secondary">
            {post.comment_count}
          </AppText>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="share-social-outline" size={18} color={colors.textSecondary} />
        </View>
      </View>
      </GlassSurface>
    </Pressable>
  );
}
