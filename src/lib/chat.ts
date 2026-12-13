import { getSupabase as getSupabaseRaw } from '@/lib/supabase';
import { copyChatMediaToConversation, deletePrivateChatMedia, resolveChatMediaUrl } from '@/lib/media';

/** Non-null accessor: throws a friendly error when Supabase isn't configured. */
function getSupabase() {
  const s = getSupabaseRaw();
  if (!s) throw new Error('Supabase is not configured — check the app settings.');
  return s;
}

export interface ConversationRow {
  conversation_id: string;
  type: 'private' | 'group';
  title: string | null;
  avatar_url: string | null;
  other_id: string | null;
  other_username: string | null;
  other_full_name: string | null;
  other_avatar: string | null;
  other_last_seen: string | null;
  last_message: string | null;
  last_message_at: string | null;
  last_sender_id: string | null;
  unread: number;
  pinned: boolean;
  muted: boolean;
}

export interface Reaction {
  emoji: string;
  user_id: string;
}

export interface MessageRow {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_avatar: string | null;
  content: string | null;
  media_url: string | null;
  /** Original private object path, retained for safe forwarding. */
  media_storage_path?: string | null;
  media_type: string | null;
  reply_to_id: string | null;
  reply_preview: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  other_read_at: string | null;
  reactions: Reaction[];
}

/** All my conversations (other side's card + last message + unread + pin/mute). */
export async function listConversations(): Promise<ConversationRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('my_conversations');
  if (error) throw new Error(error.message);
  return (data ?? []) as ConversationRow[];
}

/** Messages of one conversation, newest first (paged). */
export async function fetchMessages(conversationId: string, before?: string, limit = 50): Promise<MessageRow[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('message_feed', {
    conv: conversationId,
    before: before ?? null,
    lim: limit,
  });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Record<string, unknown>[];
  return Promise.all(rows.map(async (m) => {
    const path = typeof m.media_url === 'string' ? m.media_url : null;
    let mediaUrl: string | null = null;
    if (path) {
      try { mediaUrl = await resolveChatMediaUrl(path); } catch { mediaUrl = null; }
    }
    return {
      ...(m as unknown as MessageRow),
      media_url: mediaUrl,
      media_storage_path: path,
      reactions: Array.isArray(m.reactions) ? (m.reactions as Reaction[]) : [],
    };
  }));
}

/** Find or create the private conversation with another user. */
export async function startPrivateChat(otherId: string): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('start_private_conversation', { other: otherId });
  if (error) throw new Error(error.message);
  return String(data);
}

/** Send a text message (returns the inserted row). */
export async function sendMessage(
  conversationId: string,
  content: string,
  replyToId?: string
): Promise<{ id: string; created_at: string }> {
  const supabase = getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: user.id,
      content: content.trim(),
      reply_to_id: replyToId ?? null,
    })
    .select('id, created_at')
    .single();
  if (error) throw new Error(error.message);
  return data as { id: string; created_at: string };
}

/** Send a media message (photo or voice note) with optional caption. */
export async function sendMediaMessage(
  conversationId: string,
  media: { url: string; type: 'image' | 'voice'; caption?: string; replyToId?: string }
): Promise<{ id: string; created_at: string }> {
  const supabase = getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: user.id,
      content: media.caption?.trim() || null,
      media_url: media.url,
      media_type: media.type,
      reply_to_id: media.replyToId ?? null,
    })
    .select('id, created_at')
    .single();
  if (error) throw new Error(error.message);
  return data as { id: string; created_at: string };
}

/** Create a group conversation (caller becomes owner). */
export async function createGroup(title: string, description?: string): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('create_group', {
    p_title: title,
    p_description: description ?? null,
    p_privacy: 'private',
  });
  if (error) throw new Error(error.message);
  return String(data);
}

/** Add a member to a group (owner/admin via RLS policy). */
export async function addGroupMember(conversationId: string, userId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('conversation_participants')
    .insert({ conversation_id: conversationId, user_id: userId, role: 'member' });
  if (error) throw new Error(error.message);
}

/** Mark a conversation read up to a message. */
export async function markRead(conversationId: string, messageId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('mark_conversation_read', { conv: conversationId, msg: messageId });
  if (error) throw new Error(error.message);
}

/** Pin / mute my side of a conversation. */
export async function setConversationFlags(
  conversationId: string,
  flags: { pinned?: boolean; muted?: boolean }
): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('set_conversation_flags', {
    conv: conversationId,
    p_pinned: flags.pinned ?? null,
    p_muted: flags.muted ?? null,
  });
  if (error) throw new Error(error.message);
}

/** Edit my message. */
export async function editMessage(messageId: string, content: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('messages')
    .update({ content: content.trim(), edited_at: new Date().toISOString() })
    .eq('id', messageId);
  if (error) throw new Error(error.message);
}

/** Soft-delete a message (own always; owner/admin may moderate in groups). */
export async function deleteMessage(messageId: string): Promise<void> {
  const supabase = getSupabase();
  const { data: before } = await supabase.from('messages').select('media_url').eq('id', messageId).maybeSingle();
  const { error } = await supabase.rpc('delete_message', { msg_id: messageId });
  if (error) throw new Error(error.message);
  if (before?.media_url && !/^https?:\/\//i.test(before.media_url)) {
    await deletePrivateChatMedia(before.media_url).catch(() => {});
  }
}

/** Forward a message's content/media into another conversation. */
export async function forwardMessage(source: MessageRow, targetConversationId: string): Promise<void> {
  if (source.media_url && (source.media_type === 'image' || source.media_type === 'voice')) {
    const sourcePath = source.media_storage_path ?? source.media_url;
    const path = await copyChatMediaToConversation(sourcePath, targetConversationId, source.media_type);
    await sendMediaMessage(targetConversationId, {
      url: path,
      type: source.media_type,
      caption: source.content ?? undefined,
    });
    return;
  }
  if (source.content) {
    await sendMessage(targetConversationId, source.content);
    return;
  }
  throw new Error('Nothing to forward in that message.');
}

/** Toggle my emoji reaction on a message. */
export async function toggleReaction(messageId: string, emoji: string, remove: boolean): Promise<void> {
  const supabase = getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  if (remove) {
    const { error } = await supabase
      .from('message_reactions')
      .delete()
      .eq('message_id', messageId)
      .eq('user_id', user.id)
      .eq('emoji', emoji);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from('message_reactions')
      .upsert({ message_id: messageId, user_id: user.id, emoji }, { onConflict: 'message_id,user_id,emoji' });
    if (error) throw new Error(error.message);
  }
}

export interface MediaItem {
  id: string;
  media_url: string;
  media_type: string | null;
  created_at: string;
}

export interface GroupMember {
  user_id: string;
  role: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  last_seen_at: string | null;
}

export interface SearchHit {
  id: string;
  content: string | null;
  created_at: string;
  sender_id: string;
}

/** Media shared in a conversation (photos + voice notes). */
export async function listMediaMessages(conversationId: string, limit = 30): Promise<MediaItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('messages')
    .select('id, media_url, media_type, created_at')
    .eq('conversation_id', conversationId)
    .not('media_url', 'is', null)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return Promise.all(((data ?? []) as MediaItem[]).map(async (item) => {
    try {
      return { ...item, media_url: (await resolveChatMediaUrl(item.media_url)) ?? '' };
    } catch {
      return { ...item, media_url: '' };
    }
  }));
}

/** Search message text inside one conversation. */
export async function searchMessages(conversationId: string, query: string, limit = 25): Promise<SearchHit[]> {
  const supabase = getSupabase();
  const q = query.trim();
  if (!q) return [];
  const { data, error } = await supabase
    .from('messages')
    .select('id, content, created_at, sender_id')
    .eq('conversation_id', conversationId)
    .is('deleted_at', null)
    .ilike('content', `%${q}%`)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as SearchHit[];
}

/** Members of a group conversation with profile cards. */
export async function listGroupMembers(conversationId: string): Promise<GroupMember[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('list_conversation_members', { conv: conversationId });
  if (error) throw new Error(error.message);
  return (data ?? []) as GroupMember[];
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function formatDay(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function isOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 5 * 60 * 1000;
}

// ============ Phase 5 — group management (migration 0010) ============

export interface GroupMeta {
  id: string;
  type: 'private' | 'group';
  title: string | null;
  description: string | null;
  rules: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  privacy: string;
  category: string | null;
  announcementsOnly: boolean;
  pinnedMessageId: string | null;
  pinnedContent: string | null;
  myRole: 'owner' | 'admin' | 'member' | null;
}

/** Conversation meta + my role + pinned message preview (one call). */
export async function getConversationMeta(conversationId: string): Promise<GroupMeta> {
  const supabase = getSupabase();
  const me = (await supabase.auth.getUser()).data.user?.id;
  const [{ data: conv, error: cErr }, { data: part }, { data: pin }] = await Promise.all([
    supabase
      .from('conversations')
      .select('id, type, title, description, rules, avatar_url, cover_url, privacy, category, announcements_only, pinned_message_id')
      .eq('id', conversationId)
      .single(),
    supabase
      .from('conversation_participants')
      .select('role')
      .eq('conversation_id', conversationId)
      .eq('user_id', me ?? '')
      .maybeSingle(),
    supabase
      .from('conversations')
      .select('pinned_message:messages!conversations_pinned_message_id_fkey(id, content, sender_id)')
      .eq('id', conversationId)
      .maybeSingle(),
  ]);
  if (cErr) throw new Error(cErr.message);
  const pinned = (pin as { pinned_message?: { id: string; content: string | null; sender_id: string } | null } | null)?.pinned_message ?? null;
  return {
    id: String(conv.id),
    type: conv.type === 'group' ? 'group' : 'private',
    title: conv.title ?? null,
    description: conv.description ?? null,
    rules: (conv.rules as string | null) ?? null,
    avatarUrl: conv.avatar_url ?? null,
    coverUrl: conv.cover_url ?? null,
    privacy: String(conv.privacy ?? 'private'),
    category: (conv.category as string | null) ?? null,
    announcementsOnly: !!conv.announcements_only,
    pinnedMessageId: conv.pinned_message_id ?? null,
    pinnedContent: pinned?.content ?? null,
    myRole: (part?.role as GroupMeta['myRole']) ?? null,
  };
}

/** Owner: promote/demote a member (admin | member). */
export async function setGroupMemberRole(
  conversationId: string,
  userId: string,
  role: 'admin' | 'member'
): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('set_group_member_role', {
    conv: conversationId,
    target: userId,
    new_role: role,
  });
  if (error) throw new Error(error.message);
}

/** Owner removes anyone but the owner; admins remove plain members. */
export async function removeGroupMember(conversationId: string, userId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('remove_group_member', {
    conv: conversationId,
    target: userId,
  });
  if (error) throw new Error(error.message);
}

/** Leave a group (owner hands ownership to the earliest admin/member). */
export async function leaveGroup(conversationId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('leave_group', { conv: conversationId });
  if (error) throw new Error(error.message);
}

/** Owner deletes the whole group. */
export async function deleteGroup(conversationId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('delete_group', { conv: conversationId });
  if (error) throw new Error(error.message);
}

/** Owner/admin edit the group profile. */
export async function updateGroupProfile(
  conversationId: string,
  patch: {
    title: string;
    description?: string | null;
    avatarUrl?: string | null;
    coverUrl?: string | null;
    privacy?: 'private' | 'public';
    category?: string | null;
    announcementsOnly?: boolean;
  }
): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('update_group_profile', {
    conv: conversationId,
    p_title: patch.title,
    p_description: patch.description ?? null,
    p_avatar_url: patch.avatarUrl ?? null,
    p_cover_url: patch.coverUrl ?? null,
    p_privacy: patch.privacy ?? 'private',
    p_announcements_only: patch.announcementsOnly ?? false,
  });
  if (error) throw new Error(error.message);
  if (patch.category !== undefined) {
    const { error: categoryError } = await supabase.rpc('set_group_category', {
      conv: conversationId,
      p_category: patch.category,
    });
    if (categoryError) throw new Error(categoryError.message);
  }
}

/** Owner/admin pin a message (null unpins). One pin per group. */
export async function pinMessage(conversationId: string, messageId: string | null): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('pin_message', {
    conv: conversationId,
    msg: messageId,
  });
  if (error) throw new Error(error.message);
}
