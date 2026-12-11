/**
 * Post detail (mockup B3) — the post on top, comment thread, composer
 * pinned at the bottom. Author can delete their post; authors of posts
 * can delete any comment on it (0013 policy).
 */
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { router, useLocalSearchParams } from 'expo-router';

import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { Avatar } from '@/components/ui/avatar';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { PostCard } from '@/components/post-card';
import { useAuth } from '@/auth/AuthProvider';
import {
  addComment,
  avatarColor,
  deleteComment,
  deletePost,
  endPoll,
  fetchComments,
  fetchPost,
  initialsOf,
  likePost,
  unlikePost,
  votePoll,
  type CommentRow,
  type FeedPost,
} from '@/lib/feed';

export default function PostDetail() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const user = session?.user;
  const { id } = useLocalSearchParams<{ id: string }>();
  const [post, setPost] = useState<FeedPost | null>(null);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ kind: 'comment' | 'post'; id: string } | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [p, c] = await Promise.all([fetchPost(id), fetchComments(id)]);
      setPost(p);
      setComments(c);
    } catch {
      /* keep */
    }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(load, 120);
    return () => clearTimeout(t);
  }, [load]);

  const send = async () => {
    if (!draft.trim() || !id || busy) return;
    setBusy(true);
    try {
      await addComment(id, draft.trim());
      setDraft('');
      await load();
    } catch {
      /* ignore */
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    try {
      if (pendingDelete.kind === 'comment') {
        await deleteComment(pendingDelete.id);
        setPendingDelete(null);
        await load();
      } else {
        await deletePost(pendingDelete.id);
        setPendingDelete(null);
        router.back();
      }
    } catch {
      setPendingDelete(null);
    }
  };

  return (
    <Screen scroll padded={false} edges={['top']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingHorizontal: spacing.xl,
          paddingVertical: spacing.md,
        }}>
        <Pressable onPress={() => router.back()} hitSlop={8} testID="post-back">
          <Ionicons name="arrow-back" size={23} color={colors.text} />
        </Pressable>
        <AppText variant="title" style={{ flex: 1 }}>
          Post
        </AppText>
        {post && post.author_id === user?.id ? (
          <Pressable onPress={() => setPendingDelete({ kind: 'post', id: post.id })} hitSlop={8} testID="post-delete">
            <Ionicons name="trash-outline" size={21} color={colors.danger} />
          </Pressable>
        ) : null}
      </View>

      <View style={{ paddingHorizontal: spacing.xl }}>
        {post ? (
          <PostCard
            post={post}
            myId={user?.id}
            onLike={async () => {
              try {
                if (post.liked_by_me) await unlikePost(post.id);
                else await likePost(post.id);
                await load();
              } catch {
                /* ignore */
              }
            }}
            onVote={async (i) => {
              if (!post.poll) return;
              try {
                await votePoll(post.poll.id, i);
                await load();
              } catch {
                /* ignore */
              }
            }}
            onEndPoll={async () => {
              if (!post.poll) return;
              try {
                await endPoll(post.poll.id);
                await load();
              } catch {
                /* ignore */
              }
            }}
          />
        ) : (
          <AppText tone="secondary" center style={{ marginTop: spacing.xxl }}>
            This post is no longer visible.
          </AppText>
        )}

        <AppText variant="caption" tone="secondary" style={{ marginVertical: spacing.md }}>
          Comments
        </AppText>

        {comments.map((c) => {
          const canDelete = user && (c.author_id === user.id || post?.author_id === user.id);
          return (
            <Pressable
              key={c.id}
              testID="comment-item"
              onLongPress={() => canDelete && setPendingDelete({ kind: 'comment', id: c.id })}
              style={{
                flexDirection: 'row',
                gap: spacing.md,
                backgroundColor: colors.surface,
                borderRadius: radii.lg,
                borderWidth: 1,
                borderColor: colors.border,
                padding: spacing.md,
                marginBottom: spacing.sm,
              }}>
              <Avatar
                initials={initialsOf(c.full_name, c.username)}
                color={avatarColor(c.author_id)}
                uri={c.avatar_url}
                size={30}
              />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                  <AppText variant="bodyBold">{c.full_name || c.username}</AppText>
                  <AppText variant="caption" tone="secondary">
                    {new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </AppText>
                </View>
                <AppText variant="body" style={{ marginTop: 2 }}>
                  {c.content}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingHorizontal: spacing.xl,
          paddingVertical: spacing.md,
        }}>
        <Avatar
          initials={initialsOf('', user?.email?.split('@')[0] ?? '')}
          color={avatarColor(user?.id ?? 'me')}
          size={32}
        />
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.inputBg,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: spacing.lg,
          }}>
          <TextInput
            testID="comment-input"
            placeholder="Add a comment…"
            placeholderTextColor={colors.textSecondary}
            value={draft}
            onChangeText={setDraft}
            style={{ flex: 1, color: colors.text, fontSize: 13, paddingVertical: spacing.md }}
          />
        </View>
        <Pressable testID="comment-send" onPress={send} hitSlop={8} disabled={busy}>
          <Ionicons name="send" size={21} color={colors.primary} />
        </Pressable>
      </View>

      {pendingDelete ? (
        <View
          testID="confirm-bar"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            marginHorizontal: spacing.xl,
            marginBottom: spacing.lg,
            padding: spacing.md,
            borderRadius: radii.lg,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.danger,
          }}>
          <AppText variant="caption" style={{ flex: 1 }}>
            {pendingDelete.kind === 'comment' ? 'Delete this comment?' : 'Delete this post?'}
          </AppText>
          <Pressable testID="confirm-cancel" onPress={() => setPendingDelete(null)}>
            <AppText variant="caption" tone="secondary">
              Cancel
            </AppText>
          </Pressable>
          <Pressable testID="confirm-delete" onPress={confirmDelete}>
            <AppText variant="caption" tone="danger">
              Delete
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </Screen>
  );
}
