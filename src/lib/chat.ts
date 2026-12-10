import { getSupabase as getSupabaseRaw } from '@/lib/supabase';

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
  return ((data ?? []) as Array<Record<string, unknown>>).map((m) => ({
    ...(m as unknown as MessageRow),
    reactions: Array.isArray(m.reactions) ? (m.reactions as Reaction[]) : [],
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

/** Soft-delete my message. */
export async function deleteMessage(messageId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('messages')
    .update({ deleted_at: new Date().toISOString(), content: null })
    .eq('id', messageId);
  if (error) throw new Error(error.message);
}

/** Forward a message's content/media into another conversation. */
export async function forwardMessage(source: MessageRow, targetConversationId: string): Promise<void> {
  if (source.media_url && (source.media_type === 'image' || source.media_type === 'voice')) {
    await sendMediaMessage(targetConversationId, {
      url: source.media_url,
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
