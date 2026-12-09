import { getSupabase as getSupabaseRaw } from '@/lib/supabase';

/** Non-null accessor: throws a friendly error when Supabase isn't configured. */
function getSupabase() {
  const s = getSupabaseRaw();
  if (!s) throw new Error('Supabase is not configured — check the app settings.');
  return s;
}

export interface UserCard {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  last_seen_at: string | null;
}

export interface ProfileCard extends UserCard {
  bio: string;
  cover_url: string | null;
  created_at: string;
}

export type Relationship =
  | { state: 'none' }
  | { state: 'outgoing'; requestId: string }
  | { state: 'incoming'; requestId: string }
  | { state: 'friends' }
  | { state: 'blocked_by_me' };

async function meId(): Promise<string> {
  const supabase = getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  return user.id;
}

/** People search (trigram, privacy-gated via RLS functions). */
export async function searchUsers(q: string): Promise<UserCard[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('search_users', { q: q.trim(), max_results: 20 });
  if (error) throw new Error(error.message);
  return (data ?? []) as UserCard[];
}

/** My accepted friends as cards. */
export async function myFriendCards(): Promise<UserCard[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('my_friend_cards');
  if (error) throw new Error(error.message);
  return (data ?? []) as UserCard[];
}

/** One profile card (empty if not visible to me). */
export async function getProfileCard(id: string): Promise<ProfileCard | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('get_profile_card', { target: id });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as ProfileCard[];
  return rows[0] ?? null;
}

export async function mutualFriendsCount(otherId: string): Promise<number> {
  const me = await meId();
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('mutual_friends_count', { a: me, b: otherId });
  if (error) return 0;
  return typeof data === 'number' ? data : 0;
}

/** Current relationship between me and another user. */
export async function getRelationship(otherId: string): Promise<Relationship> {
  const me = await meId();
  const supabase = getSupabase();

  const { data: blocked } = await supabase
    .from('blocked_users')
    .select('blocked_id')
    .eq('blocker_id', me)
    .eq('blocked_id', otherId)
    .maybeSingle();
  if (blocked) return { state: 'blocked_by_me' };

  const { data: row, error } = await supabase
    .from('friendships')
    .select('id, requester_id, addressee_id, status')
    .or(`and(requester_id.eq.${me},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${me})`)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) return { state: 'none' };
  if (row.status === 'accepted') return { state: 'friends' };
  return row.requester_id === me
    ? { state: 'outgoing', requestId: row.id }
    : { state: 'incoming', requestId: row.id };
}

/**
 * Send a friend request. If the other person already requested me,
 * accept their request instead (instant friends).
 */
export async function sendFriendRequest(otherId: string): Promise<Relationship> {
  const me = await meId();
  const supabase = getSupabase();
  const rel = await getRelationship(otherId);
  if (rel.state === 'friends') return rel;
  if (rel.state === 'incoming') {
    await respondToRequest(rel.requestId, true);
    return { state: 'friends' };
  }
  if (rel.state === 'outgoing') return rel;

  const { error } = await supabase
    .from('friendships')
    .insert({ requester_id: me, addressee_id: otherId, status: 'pending' });
  if (error) {
    if (error.code === '42501') throw new Error('This person limits who can send them friend requests.');
    throw new Error(error.message);
  }
  return { state: 'outgoing', requestId: '' };
}

/** Accept or decline an incoming request (decline = remove the row). */
export async function respondToRequest(requestId: string, accept: boolean): Promise<void> {
  const supabase = getSupabase();
  if (accept) {
    const { error } = await supabase
      .from('friendships')
      .update({ status: 'accepted', updated_at: new Date().toISOString() })
      .eq('id', requestId);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('friendships').delete().eq('id', requestId);
    if (error) throw new Error(error.message);
  }
}

/** Cancel my outgoing request. */
export async function cancelRequest(requestId: string): Promise<void> {
  const supabase = getSupabase();
  const me = await meId();
  const { error } = await supabase.from('friendships').delete().eq('id', requestId).eq('requester_id', me);
  if (error) throw new Error(error.message);
}

/** Remove an accepted friendship. */
export async function removeFriend(otherId: string): Promise<void> {
  const me = await meId();
  const supabase = getSupabase();
  const { error } = await supabase
    .from('friendships')
    .delete()
    .eq('status', 'accepted')
    .or(`and(requester_id.eq.${me},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${me})`);
  if (error) throw new Error(error.message);
}

/** File a report about a user (admin review queue). */
export async function reportUser(targetId: string, reason: string, details?: string): Promise<void> {
  const me = await meId();
  const supabase = getSupabase();
  const { error } = await supabase
    .from('reports')
    .insert({ reporter_id: me, target_type: 'user', target_id: targetId, reason, details: details ?? null });
  if (error) throw new Error(error.message);
}
