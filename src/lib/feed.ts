/**
 * Feed / polls / follows / activity API (v1.5 B2).
 * Backed by migrations 0013/0014: get_feed + get_stories RPCs, posts, polls,
 * post_likes, post_comments, poll_votes, follows.
 */
import { getSupabase } from '@/lib/supabase';

export type Audience = 'friends' | 'followers';

export interface FeedPoll {
  id: string;
  question: string;
  options: string[];
  multiple: boolean;
  ends_at: string;
  open: boolean;
  vote_counts: { option_index: number; count: number }[];
  my_votes: number[];
}

export interface FeedPost {
  id: string;
  content: string | null;
  media_url: string | null;
  media_type: 'image' | 'video' | null;
  audience: Audience;
  author_id: string;
  created_at: string;
  edited_at: string | null;
  username: string;
  full_name: string;
  avatar_url: string | null;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  poll: FeedPoll | null;
}

export interface StoryRow {
  id: string;
  author_id: string;
  content: string | null;
  media_url: string | null;
  media_type: 'image' | 'video' | null;
  voice_url: string | null;
  created_at: string;
  expires_at: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  is_self: boolean;
  view_count: number | null;
}

export interface CommentRow {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  created_at: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
}

export interface ProfileBrief {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  bio?: string | null;
}

export interface ActivityItem {
  id: string;
  kind: 'follow' | 'like' | 'comment';
  actor: ProfileBrief;
  text: string;
  created_at: string;
  needsFollowBack: boolean;
}

function supabase() {
  const s = getSupabase();
  if (!s) throw new Error('Supabase is not configured — check the app settings.');
  return s;
}

export async function userId(): Promise<string> {
  const {
    data: { user },
  } = await supabase().auth.getUser();
  if (!user) throw new Error('Not signed in.');
  return user.id;
}

// ---------- feed ----------

export async function fetchFeed(limit = 20, offset = 0): Promise<FeedPost[]> {
  const { data, error } = await supabase().rpc('get_feed', { p_limit: limit, p_offset: offset });
  if (error) throw new Error(error.message);
  return (data ?? []) as FeedPost[];
}

export async function fetchPost(postId: string): Promise<FeedPost | null> {
  const feed = await fetchFeed(50, 0);
  return feed.find((p) => p.id === postId) ?? null;
}

// ---------- posts ----------

export async function createPost(input: {
  content?: string | null;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | null;
  audience: Audience;
  pollId?: string | null;
}): Promise<string> {
  const me = await userId();
  const { data, error } = await supabase()
    .from('posts')
    .insert({
      author_id: me,
      content: input.content ?? null,
      media_url: input.mediaUrl ?? null,
      media_type: input.mediaUrl ? (input.mediaType ?? 'image') : null,
      audience: input.audience,
      poll_id: input.pollId ?? null,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

export async function deletePost(postId: string): Promise<void> {
  const { error } = await supabase().from('posts').delete().eq('id', postId);
  if (error) throw new Error(error.message);
}

// ---------- reactions (likes) ----------

export async function likePost(postId: string): Promise<void> {
  const me = await userId();
  const { error } = await supabase().from('post_likes').insert({ post_id: postId, user_id: me });
  if (error && !error.message.includes('duplicate')) throw new Error(error.message);
}

export async function unlikePost(postId: string): Promise<void> {
  const me = await userId();
  const { error } = await supabase().from('post_likes').delete().eq('post_id', postId).eq('user_id', me);
  if (error) throw new Error(error.message);
}

// ---------- comments ----------

export async function fetchComments(postId: string): Promise<CommentRow[]> {
  const { data, error } = await supabase()
    .from('post_comments')
    .select('id, post_id, author_id, content, created_at')
    .eq('post_id', postId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Omit<CommentRow, 'username' | 'full_name' | 'avatar_url'>[];
  if (!rows.length) return [];
  const ids = [...new Set(rows.map((r) => r.author_id))];
  const { data: profs } = await supabase()
    .from('profiles')
    .select('id, username, full_name, avatar_url')
    .in('id', ids);
  const byId = new Map((profs ?? []).map((p: ProfileBrief) => [p.id, p]));
  return rows.map((r) => ({
    ...r,
    username: byId.get(r.author_id)?.username ?? 'unknown',
    full_name: byId.get(r.author_id)?.full_name ?? 'Unknown',
    avatar_url: byId.get(r.author_id)?.avatar_url ?? null,
  }));
}

export async function addComment(postId: string, content: string): Promise<void> {
  const me = await userId();
  const { error } = await supabase()
    .from('post_comments')
    .insert({ post_id: postId, author_id: me, content });
  if (error) throw new Error(error.message);
}

export async function deleteComment(commentId: string): Promise<void> {
  const { error } = await supabase().from('post_comments').delete().eq('id', commentId);
  if (error) throw new Error(error.message);
}

// ---------- polls ----------

export async function createPoll(input: {
  question: string;
  options: string[];
  multiple: boolean;
  endsAt: string;
}): Promise<string> {
  const me = await userId();
  const { data, error } = await supabase()
    .from('polls')
    .insert({
      creator_id: me,
      question: input.question,
      options: input.options,
      multiple: input.multiple,
      ends_at: input.endsAt,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

export async function votePoll(pollId: string, optionIndex: number): Promise<void> {
  const me = await userId();
  const { error } = await supabase()
    .from('poll_votes')
    .insert({ poll_id: pollId, user_id: me, option_index: optionIndex });
  if (error && !error.message.includes('duplicate')) throw new Error(error.message);
}

export async function endPoll(pollId: string): Promise<void> {
  const { error } = await supabase()
    .from('polls')
    .update({ ends_at: new Date().toISOString() })
    .eq('id', pollId);
  if (error) throw new Error(error.message);
}

// ---------- stories (display only in B2; composer/viewer land in B3) ----------

export async function fetchStories(): Promise<StoryRow[]> {
  const { data, error } = await supabase().rpc('get_stories');
  if (error) throw new Error(error.message);
  return (data ?? []) as StoryRow[];
}

// ---------- follows ----------

export async function follow(targetId: string): Promise<void> {
  const me = await userId();
  const { error } = await supabase().from('follows').insert({ follower_id: me, followed_id: targetId });
  if (error && !error.message.includes('duplicate')) throw new Error(error.message);
}

export async function unfollow(targetId: string): Promise<void> {
  const me = await userId();
  const { error } = await supabase()
    .from('follows')
    .delete()
    .eq('follower_id', me)
    .eq('followed_id', targetId);
  if (error) throw new Error(error.message);
}

export async function isFollowing(targetId: string): Promise<boolean> {
  const me = await userId();
  const { data } = await supabase()
    .from('follows')
    .select('followed_id')
    .eq('follower_id', me)
    .eq('followed_id', targetId)
    .maybeSingle();
  return !!data;
}

export async function areFriends(otherId: string): Promise<boolean> {
  const me = await userId();
  const { data } = await supabase()
    .from('friendships')
    .select('id')
    .eq('status', 'accepted')
    .or(`and(requester_id.eq.${me},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${me})`)
    .maybeSingle();
  return !!data;
}

export async function followStats(userIdIn: string): Promise<{ followers: number; following: number; posts: number }> {
  const [f1, f2, posts] = await Promise.all([
    supabase().from('follows').select('follower_id', { count: 'exact', head: true }).eq('followed_id', userIdIn),
    supabase().from('follows').select('followed_id', { count: 'exact', head: true }).eq('follower_id', userIdIn),
    supabase().from('posts').select('id', { count: 'exact', head: true }).eq('author_id', userIdIn),
  ]);
  return {
    followers: f1.count ?? 0,
    following: f2.count ?? 0,
    posts: posts.count ?? 0,
  };
}

export async function followList(userIdIn: string, which: 'followers' | 'following'): Promise<ProfileBrief[]> {
  const col = which === 'followers' ? 'follower_id' : 'followed_id';
  const other = which === 'followers' ? 'followed_id' : 'follower_id';
  const { data, error } = await supabase()
    .from('follows')
    .select(`${col}:profiles!${col}(id, username, full_name, avatar_url)`)
    .eq(other, userIdIn)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((r: Record<string, unknown>) => r[col] as unknown as ProfileBrief)
    .filter(Boolean);
}

// ---------- profiles (brief) ----------

export async function fetchProfileBrief(userIdIn: string): Promise<ProfileBrief | null> {
  const { data, error } = await supabase()
    .from('profiles')
    .select('id, username, full_name, avatar_url, bio')
    .eq('id', userIdIn)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as ProfileBrief | null) ?? null;
}

// ---------- activity digest (last 7 days) ----------

export async function fetchActivity(): Promise<ActivityItem[]> {
  const me = await userId();
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();

  const [preferences, follows, likes, comments] = await Promise.all([
    supabase()
      .from('user_settings')
      .select('notify_friends, notify_posts')
      .eq('user_id', me)
      .maybeSingle(),
    supabase()
      .from('follows')
      .select('follower_id, created_at')
      .eq('followed_id', me)
      .gte('created_at', weekAgo)
      .order('created_at', { ascending: false })
      .limit(30),
    supabase()
      .from('post_likes')
      .select('user_id, created_at, posts!inner(author_id)')
      .eq('posts.author_id', me)
      .gte('created_at', weekAgo)
      .order('created_at', { ascending: false })
      .limit(30),
    supabase()
      .from('post_comments')
      .select('id, author_id, created_at, posts!inner(author_id)')
      .eq('posts.author_id', me)
      .neq('author_id', me)
      .gte('created_at', weekAgo)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  type Raw = { follower_id?: string; user_id?: string; author_id?: string; id?: string; created_at: string };
  const raw: { kind: ActivityItem['kind']; actorId: string; created_at: string; key: string }[] = [
    ...(preferences.data?.notify_friends === false ? [] : follows.data ?? []).map((r: Raw) => ({
      kind: 'follow' as const,
      actorId: r.follower_id as string,
      created_at: r.created_at,
      key: 'f' + r.follower_id + r.created_at,
    })),
    ...(preferences.data?.notify_posts === false ? [] : likes.data ?? []).map((r: Raw) => ({
      kind: 'like' as const,
      actorId: r.user_id as string,
      created_at: r.created_at,
      key: 'l' + r.user_id + r.created_at,
    })),
    ...(preferences.data?.notify_posts === false ? [] : comments.data ?? []).map((r: Raw) => ({
      kind: 'comment' as const,
      actorId: r.author_id as string,
      created_at: r.created_at,
      key: 'c' + r.id,
    })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));

  const ids = [...new Set(raw.map((r) => r.actorId))];
  const profMap = new Map<string, ProfileBrief>();
  if (ids.length) {
    const { data: profs } = await supabase()
      .from('profiles')
      .select('id, username, full_name, avatar_url')
      .in('id', ids);
    for (const p of (profs ?? []) as ProfileBrief[]) profMap.set(p.id, p);
  }

  const out: ActivityItem[] = [];
  for (const r of raw) {
    const actor = profMap.get(r.actorId);
    if (!actor) continue;
    const name = actor.full_name || actor.username;
    const text =
      r.kind === 'follow'
        ? `${name} started following you`
        : r.kind === 'like'
          ? `${name} reacted ❤️ to your post`
          : `${name} commented on your post`;
    const needsFollowBack = r.kind === 'follow' ? !(await isFollowing(r.actorId)) : false;
    out.push({ id: r.key, kind: r.kind, actor, text, created_at: r.created_at, needsFollowBack });
  }
  return out;
}

// ---------- time formatting ----------

export function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 6e4);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return `${Math.floor(d / 7)}w`;
}

export function timeLeft(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'ended';
  const h = Math.floor(ms / 36e5);
  if (h >= 24) return `ends in ${Math.floor(h / 24)}d`;
  if (h >= 1) return `ends in ${h}h`;
  return `ends in ${Math.max(1, Math.floor(ms / 6e4))}m`;
}

export function avatarColor(seed: string): string {
  const colors = ['#742BEB', '#086BFA', '#2ED573', '#FFA502', '#E84393', '#00B8D9'];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return colors[h % colors.length];
}

export function initialsOf(fullName: string, username: string): string {
  const src = (fullName || username || '?').trim();
  const parts = src.split(/\s+/);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}
