/**
 * Group expansion (batch B4, mockups F/G/H) — discovery, invite links,
 * direct invites, join requests, ownership transfer. RPCs live in 0014.
 */
import { getSupabase } from '@/lib/supabase';

function supabase() {
  const s = getSupabase();
  if (!s) throw new Error('Supabase is not configured — check the app settings.');
  return s;
}

export interface DiscoverGroup {
  id: string;
  title: string | null;
  description: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  rules: string | null;
  category: string | null;
  member_count: number;
  friend_count: number;
  friend_members: { full_name: string | null; username: string | null; avatar_url: string | null }[];
  last_activity_at: string | null;
  sample_members: { username: string | null; avatar_url: string | null }[];
}

export interface InviteDetails {
  found: boolean;
  conversation_id?: string;
  title?: string | null;
  description?: string | null;
  avatar_url?: string | null;
  member_count?: number;
  anyone_can_join?: boolean;
}

export interface InviteLinkRow {
  code: string;
  anyone_can_join: boolean;
  expires_at: string | null;
  revoked: boolean;
}

export interface JoinRequestRow {
  id: string;
  user_id: string;
  created_at: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
}

export interface DirectInviteRow {
  id: string;
  conversation_id: string;
  inviter_id: string;
  created_at: string;
  title: string | null;
  inviter_name: string | null;
}

// ---------- discovery (F) ----------

export async function discoverGroups(search?: string, category?: string): Promise<DiscoverGroup[]> {
  const { data, error } = await supabase().rpc('discover_groups', {
    p_search: search?.trim() || null,
    p_category: category && category !== 'All' ? category : null,
    p_limit: 30,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as DiscoverGroup[];
}

export async function joinPublicGroup(conversationId: string): Promise<'joined' | 'already_member'> {
  const { data, error } = await supabase().rpc('join_public_group', { conv: conversationId });
  if (error) throw new Error(error.message);
  return (data as { status: string }).status as 'joined' | 'already_member';
}

export async function requestJoin(conversationId: string): Promise<'requested' | 'already_member'> {
  const { data, error } = await supabase().rpc('request_join', { conv: conversationId });
  if (error) throw new Error(error.message);
  return (data as { status: string }).status as 'requested' | 'already_member';
}

// ---------- invite links (G1/G2) ----------

export async function getInviteLink(conversationId: string): Promise<InviteLinkRow | null> {
  const { data, error } = await supabase()
    .from('group_invite_links')
    .select('code, anyone_can_join, expires_at, revoked')
    .eq('conversation_id', conversationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as InviteLinkRow | null) ?? null;
}

/** Create OR regenerate the group's single invite link; returns the code. */
export async function createInviteLink(conversationId: string): Promise<string> {
  const { data, error } = await supabase().rpc('create_invite_link', { conv: conversationId });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function setInviteLinkOptions(
  conversationId: string,
  anyoneCanJoin: boolean,
  expiresAt: string | null
): Promise<void> {
  const { error } = await supabase().rpc('set_invite_link_options', {
    conv: conversationId,
    p_anyone_can_join: anyoneCanJoin,
    p_expires_at: expiresAt,
  });
  if (error) throw new Error(error.message);
}

export async function revokeInviteLinks(conversationId: string): Promise<void> {
  const { error } = await supabase().rpc('revoke_invite_links', { conv: conversationId });
  if (error) throw new Error(error.message);
}

export async function getInviteDetails(code: string): Promise<InviteDetails> {
  const { data, error } = await supabase().rpc('group_invite_details', { p_code: code.trim().toUpperCase() });
  if (error) throw new Error(error.message);
  return data as InviteDetails;
}

export async function joinByInvite(code: string): Promise<'joined' | 'requested' | 'already_member'> {
  const { data, error } = await supabase().rpc('join_group_by_invite', { p_code: code.trim().toUpperCase() });
  if (error) throw new Error(error.message);
  return (data as { status: string }).status as 'joined' | 'requested' | 'already_member';
}

// ---------- direct invites ----------

export async function sendDirectInvite(conversationId: string, inviteeId: string): Promise<void> {
  const {
    data: { user },
  } = await supabase().auth.getUser();
  if (!user) throw new Error('Not signed in.');
  const { data: existing, error: readError } = await supabase()
    .from('group_invites')
    .select('id, status')
    .eq('conversation_id', conversationId)
    .eq('invitee_id', inviteeId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (existing?.status === 'pending') throw new Error('An invite is already pending.');
  if (existing?.id) {
    const { error: deleteError } = await supabase().from('group_invites').delete().eq('id', existing.id);
    if (deleteError) throw new Error(deleteError.message);
  }
  const { error } = await supabase().from('group_invites').insert({
    conversation_id: conversationId,
    inviter_id: user.id,
    invitee_id: inviteeId,
  });
  if (error) throw new Error(error.message);
}

export async function respondInvite(inviteId: string, accept: boolean): Promise<'accepted' | 'declined'> {
  const { data, error } = await supabase().rpc('respond_group_invite', {
    p_invite_id: inviteId,
    p_accept: accept,
  });
  if (error) throw new Error(error.message);
  return (data as { status: string }).status as 'accepted' | 'declined';
}

/** My pending direct group invites, including private-group title context (RPC 0015). */
export async function listMyPendingInvites(): Promise<DirectInviteRow[]> {
  const { data: { user } } = await supabase().auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase().rpc('my_pending_group_invites');
  if (error) throw new Error(error.message);
  return (data ?? []) as DirectInviteRow[];
}

// ---------- join requests (G3) ----------

export async function listJoinRequests(conversationId: string): Promise<JoinRequestRow[]> {
  const { data, error } = await supabase()
    .from('join_requests')
    .select('id, user_id, created_at')
    .eq('conversation_id', conversationId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { id: string; user_id: string; created_at: string }[];
  if (rows.length === 0) return [];
  // two plain queries — embedded joins have proven fragile
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const { data: profs, error: pErr } = await supabase()
    .from('profiles')
    .select('id, full_name, username, avatar_url')
    .in('id', ids);
  if (pErr) throw new Error(pErr.message);
  const byId = new Map((profs ?? []).map((p) => [p.id, p]));
  return rows.map((r) => {
    const p = byId.get(r.user_id) as { full_name: string | null; username: string | null; avatar_url: string | null } | undefined;
    return {
      id: r.id,
      user_id: r.user_id,
      created_at: r.created_at,
      full_name: p?.full_name ?? null,
      username: p?.username ?? null,
      avatar_url: p?.avatar_url ?? null,
    };
  });
}

export async function decideJoinRequest(requestId: string, approve: boolean): Promise<'approved' | 'declined'> {
  const { data, error } = await supabase().rpc('decide_join_request', {
    p_request_id: requestId,
    p_approve: approve,
  });
  if (error) throw new Error(error.message);
  return (data as { status: string }).status as 'approved' | 'declined';
}

// ---------- public group rules (F2) ----------

export async function updateGroupRules(conversationId: string, rules: string): Promise<void> {
  const { error } = await supabase().rpc('update_group_rules', {
    conv: conversationId,
    p_rules: rules,
  });
  if (error) throw new Error(error.message);
}

// ---------- ownership transfer (H1) ----------

export async function transferOwnership(conversationId: string, newOwnerId: string): Promise<void> {
  const { error } = await supabase().rpc('transfer_ownership', {
    conv: conversationId,
    p_new_owner: newOwnerId,
  });
  if (error) throw new Error(error.message);
}

/** Copy helper for G1 — mockup link format mygroup.app/j/CODE. */
export function inviteUrl(code: string): string {
  return `https://mygroup.app/j/${code}`;
}

export function timeAgoLabel(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
