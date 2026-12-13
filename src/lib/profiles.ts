import { getSupabase as getSupabaseRaw } from '@/lib/supabase';

/** Non-null accessor: throws a friendly error when Supabase isn't configured. */
function getSupabase() {
  const s = getSupabaseRaw();
  if (!s) throw new Error('Supabase is not configured — check the app settings.');
  return s;
}

export interface Profile {
  id: string;
  username: string;
  full_name: string;
  bio: string;
  avatar_url: string | null;
  cover_url: string | null;
  created_at: string;
  updated_at: string;
}

export async function getMyProfile(): Promise<Profile | null> {
  const supabase = getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name, bio, avatar_url, cover_url, created_at, updated_at')
    .eq('id', user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Profile | null) ?? null;
}

export async function getProfile(id: string): Promise<Profile | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name, bio, avatar_url, cover_url, created_at, updated_at')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Profile | null) ?? null;
}

export interface ProfilePatch {
  full_name?: string;
  username?: string;
  bio?: string;
  avatar_url?: string;
  cover_url?: string;
}

export async function updateProfile(patch: ProfilePatch): Promise<void> {
  const supabase = getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  const { error } = await supabase
    .from('profiles')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', user.id);
  if (error) {
    if (error.code === '23505') throw new Error('That username is already taken. Try another one.');
    if (error.code === '23514') throw new Error('Username must be 3–24 characters: letters, numbers, underscore.');
    throw new Error(error.message);
  }
}

/** Total accepted friends of a user (SECURITY DEFINER RPC — counts are public). */
export async function getFriendCount(userId: string): Promise<number> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('friend_count', { target: userId });
  if (error) return 0;
  return typeof data === 'number' ? data : 0;
}

/** Block a user (RLS: only rows where I am the blocker are allowed). */
export async function blockUser(targetId: string): Promise<void> {
  const supabase = getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  if (targetId === user.id) throw new Error('You cannot block yourself.');
  const { error } = await supabase.from('blocked_users').insert({ blocker_id: user.id, blocked_id: targetId });
  if (error && error.code !== '23505') throw new Error(error.message); // already blocked = fine
}

export async function unblockUser(targetId: string): Promise<void> {
  const supabase = getSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  const { error } = await supabase
    .from('blocked_users')
    .delete()
    .eq('blocker_id', user.id)
    .eq('blocked_id', targetId);
  if (error) throw new Error(error.message);
}

export function joinedLabel(iso: string): string {
  const d = new Date(iso);
  return `Joined ${d.toLocaleString('en-US', { month: 'long', year: 'numeric' })}`;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_COLORS = ['#086BFA', '#742BEB', '#FF6B6B', '#2ED573', '#E08600', '#0B57D0'];
export function colorForId(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
