import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { deleteNotification, fetchNotifications, markAllNotificationsRead, markNotificationRead, notificationRoute, subscribeNotifications, type AppNotification } from '@/lib/notifications';
import { avatarColor, initialsOf, relTime } from '@/lib/feed';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

function iconForType(type: string): keyof typeof Ionicons.glyphMap {
  if (type.startsWith('friend') || type === 'follow') return 'people-outline';
  if (type === 'message' || type === 'group_message') return 'chatbubble-ellipses-outline';
  if (type.startsWith('post_') || type === 'poll_vote') return 'heart-outline';
  if (type.includes('group') || type === 'join_request') return 'people-circle-outline';
  return 'notifications-outline';
}

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const [rows, setRows] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setRows(await fetchNotifications());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    const refresh = () => { if (active) void load(); };
    void load();
    let unsubscribe: (() => void) | undefined;
    void (async () => {
      try {
        const { getSupabase } = await import('@/lib/supabase');
        const supabase = getSupabase();
        const { data: { user } } = await supabase?.auth.getUser() ?? { data: { user: null } };
        if (active && user) unsubscribe = subscribeNotifications(user.id, refresh);
      } catch { /* retain the last list; manual focus/reload still works */ }
    })();
    return () => { active = false; unsubscribe?.(); };
  }, [load]));

  async function markAllRead() {
    if (busy || rows.every((row) => row.read_at)) return;
    setBusy(true);
    const now = new Date().toISOString();
    setRows((current) => current.map((row) => ({ ...row, read_at: row.read_at ?? now })));
    try {
      await markAllNotificationsRead();
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not mark notifications read.');
      void load();
    } finally { setBusy(false); }
  }

  async function openRow(row: AppNotification) {
    if (!row.read_at) {
      setRows((current) => current.map((item) => item.id === row.id ? { ...item, read_at: new Date().toISOString() } : item));
      void markNotificationRead(row.id).catch(() => {});
    }
    const target = notificationRoute(row);
    if (target) router.push(target as never);
  }

  async function removeRow(id: string) {
    setRows((current) => current.filter((row) => row.id !== id));
    try { await deleteNotification(id); }
    catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete notification.');
      void load();
    }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg, gap: spacing.sm }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} testID="notifications-back" />
        <AppText variant="heading" style={{ flex: 1 }}>Notifications</AppText>
        <Pressable onPress={() => void markAllRead()} disabled={busy || rows.every((row) => row.read_at)} hitSlop={8} testID="notifications-mark-all-read">
          <AppText variant="caption" tone={busy || rows.every((row) => row.read_at) ? 'secondary' : 'primary'}>Mark all read</AppText>
        </Pressable>
      </View>

      {error ? <AppText variant="caption" tone="danger" style={{ marginTop: spacing.md }} testID="notifications-error">{error}</AppText> : null}
      {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} /> : rows.length === 0 ? (
        <Card style={{ marginTop: spacing.xl }} testID="notifications-empty">
          <Ionicons name="notifications-off-outline" size={28} color={colors.textSecondary} style={{ alignSelf: 'center' }} />
          <AppText variant="bodyBold" center style={{ marginTop: spacing.md }}>You’re all caught up</AppText>
          <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.xs }}>
            Follows, friend requests, messages, and post activity will appear here.
          </AppText>
        </Card>
      ) : (
        <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
          {rows.map((row) => {
            const actorName = row.actor?.full_name || row.actor?.username || 'Someone';
            return (
              <Card key={row.id} padded={false} style={{ flexDirection: 'row', alignItems: 'center', borderColor: row.read_at ? colors.border : colors.primary + '66', backgroundColor: row.read_at ? colors.surface : colors.primary + '10' }} testID="notification-row">
                <Pressable onPress={() => void openRow(row)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md }} testID={`notification-open-${row.id}`}>
                  <View>
                    <Avatar initials={initialsOf(actorName, row.actor?.username ?? '')} color={avatarColor(row.actor?.id ?? row.id)} uri={row.actor?.avatar_url ?? null} size={42} />
                    <View style={{ position: 'absolute', right: -3, bottom: -3, width: 21, height: 21, borderRadius: 11, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name={iconForType(row.type)} size={11} color="#FFFFFF" />
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyBold">{actorName}</AppText>
                    <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }}>{row.body}</AppText>
                    <AppText variant="tiny" tone="secondary" style={{ marginTop: 3 }}>{relTime(row.created_at)} ago</AppText>
                  </View>
                  {!row.read_at ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} /> : null}
                </Pressable>
                <Pressable onPress={() => void removeRow(row.id)} hitSlop={10} style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.lg }} accessibilityRole="button" accessibilityLabel={`Delete notification from ${actorName}`} testID={`notification-delete-${row.id}`}>
                  <Ionicons name="close" size={17} color={colors.textSecondary} />
                </Pressable>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
