import { getSupabase as getSupabaseRaw } from '@/lib/supabase';

function supabase() {
  const client = getSupabaseRaw();
  if (!client) throw new Error('Notifications require a signed-in account.');
  return client;
}

export interface AppNotification {
  id: string;
  actor_id: string | null;
  type: string;
  entity_id: string | null;
  body: string;
  read_at: string | null;
  created_at: string;
  actor: { id: string; username: string; full_name: string; avatar_url: string | null } | null;
}

type NotificationRecord = Omit<AppNotification, 'actor'>;

export async function fetchNotifications(limit = 60): Promise<AppNotification[]> {
  const client = supabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) throw new Error('Sign in to view notifications.');
  const { data, error } = await client.from('notifications')
    .select('id, actor_id, type, entity_id, body, read_at, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as NotificationRecord[];
  const actorIds = [...new Set(rows.map((row) => row.actor_id).filter((id): id is string => Boolean(id)))];
  const actors = new Map<string, AppNotification['actor']>();
  if (actorIds.length) {
    const { data: profiles, error: profileError } = await client.from('profiles')
      .select('id, username, full_name, avatar_url')
      .in('id', actorIds);
    if (profileError) throw new Error(profileError.message);
    for (const profile of profiles ?? []) actors.set(profile.id, profile);
  }
  return rows.map((row) => ({ ...row, body: row.body ?? '', actor: row.actor_id ? actors.get(row.actor_id) ?? null : null }));
}

export async function getUnreadNotificationCount(): Promise<number> {
  const client = supabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) return 0;
  const { count, error } = await client.from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .is('read_at', null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await supabase().from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
    .is('read_at', null);
  if (error) throw new Error(error.message);
}

export async function markAllNotificationsRead(): Promise<void> {
  const client = supabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) return;
  const { error } = await client.from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .is('read_at', null);
  if (error) throw new Error(error.message);
}

export async function deleteNotification(id: string): Promise<void> {
  const { error } = await supabase().from('notifications').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export function subscribeNotifications(userId: string, onChange: () => void): () => void {
  const client = supabase();
  const channel = client.channel(`notifications:${userId}`)
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}`,
    }, onChange)
    .subscribe();
  return () => { void client.removeChannel(channel); };
}

export function notificationRoute(item: Pick<AppNotification, 'actor_id' | 'type' | 'entity_id'>): { pathname: string; params?: Record<string, string> } | string | null {
  switch (item.type) {
    case 'message':
    case 'group_message':
      return item.entity_id ? { pathname: '/(main)/chat/[id]', params: { id: item.entity_id } } : null;
    case 'post_like':
    case 'post_comment':
    case 'poll_vote':
      return item.entity_id ? { pathname: '/(main)/post/[id]', params: { id: item.entity_id } } : null;
    case 'friend_request':
      return { pathname: '/(main)/friends', params: { tab: 'requests' } };
    case 'follow':
    case 'friend_accept':
      return item.actor_id ? { pathname: '/(main)/user/[id]', params: { id: item.actor_id } } : null;
    case 'group_invite':
      return '/(main)/groups';
    case 'join_request':
      return item.entity_id ? { pathname: '/(main)/group-requests', params: { id: item.entity_id } } : null;
    default:
      return null;
  }
}
