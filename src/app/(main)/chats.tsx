import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import {
  formatTime,
  isOnline,
  listConversations,
  setConversationFlags,
  type ConversationRow,
} from '@/lib/chat';
import { colorForId, initialsOf } from '@/lib/profiles';
import { getSupabase as getSupabaseRaw } from '@/lib/supabase';
import { gradient, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { LinearGradient } from 'expo-linear-gradient';

export default function Chats() {
  const { colors } = useTheme();
  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(true);
  const [meId, setMeId] = useState('');

  useEffect(() => {
    const s = getSupabaseRaw();
    if (!s) return;
    s.auth.getUser().then(({ data: { user } }) => {
      if (user) setMeId(user.id);
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await listConversations();
      setRows(r);
    } catch {
      /* keep last data */
    } finally {
      setBusy(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => {
        load();
      }, 0);
      return () => clearTimeout(t);
    }, [load])
  );

  // Refetch when any message lands (RLS-filtered realtime — only my conversations arrive)
  useEffect(() => {
    const s = getSupabaseRaw();
    if (!s) return;
    const ch = s
      .channel('chats-list')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        load();
      })
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversation_participants' },
        () => {
          load();
        }
      )
      .subscribe();
    return () => {
      s.removeChannel(ch);
    };
  }, [load]);

  const filtered = rows.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const name = (r.other_full_name ?? r.title ?? '').toLowerCase();
    return name.includes(q) || (r.last_message ?? '').toLowerCase().includes(q);
  });

  function toggleFlag(row: ConversationRow, key: 'pinned' | 'muted') {
    const next = !row[key];
    setRows((rs) => rs.map((r) => (r.conversation_id === row.conversation_id ? { ...r, [key]: next } : r)));
    setConversationFlags(row.conversation_id, { [key]: next }).catch(() => {
      setRows((rs) => rs.map((r) => (r.conversation_id === row.conversation_id ? { ...r, [key]: !next } : r)));
    });
  }

  return (
    <Screen scroll={false}>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg }}>
        <AppText variant="title">Chats</AppText>
        <Pressable
          onPress={() => router.push('/(main)/new-chat')}
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: colors.inputBg,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name="create-outline" size={20} color={colors.text} />
        </Pressable>
      </View>

      <View style={{ marginTop: spacing.md }}>
        <Input icon="search" placeholder="Search chats and people" value={query} onChangeText={setQuery} autoCapitalize="none" />
      </View>

      {busy ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxl }} />
      ) : filtered.length === 0 ? (
        <View style={{ alignItems: 'center', marginTop: spacing.xxxl }}>
          <Ionicons name="chatbubbles-outline" size={48} color={colors.textSecondary} />
          <AppText variant="heading" style={{ marginTop: spacing.lg }}>
            {query ? 'No chats found' : 'No chats yet'}
          </AppText>
          <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.sm, maxWidth: 260 }}>
            {query ? 'Try a different search.' : 'Add friends and tap the pencil icon to start your first chat.'}
          </AppText>
        </View>
      ) : (
        <View style={{ marginTop: spacing.sm }}>
          {filtered.map((row) => {
            const name = row.other_full_name ?? row.title ?? 'Unknown';
            const preview = row.last_message
              ? row.last_sender_id === meId && meId
                ? `You: ${row.last_message}`
                : row.last_message
              : 'Say hi 👋';
            return (
              <Pressable
                key={row.conversation_id}
                onPress={() =>
                  router.push({
                    pathname: '/(main)/chat/[id]',
                    params: {
                      id: row.conversation_id,
                      name,
                      avatar: row.other_avatar ?? '',
                      otherId: row.other_id ?? '',
                      lastSeen: row.other_last_seen ?? '',
                    },
                  })
                }
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: spacing.md,
                  gap: spacing.md,
                }}>
                <Avatar
                  initials={initialsOf(name)}
                  color={colorForId(row.other_id ?? row.conversation_id)}
                  uri={row.other_avatar}
                  size={52}
                  online={isOnline(row.other_last_seen)}
                />
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyBold" numberOfLines={1}>
                    {name}
                  </AppText>
                  <AppText
                    variant="caption"
                    tone={row.unread > 0 ? 'primary' : 'secondary'}
                    numberOfLines={1}
                    style={{ marginTop: 2 }}>
                    {preview}
                  </AppText>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <AppText variant="tiny" tone="secondary">
                    {row.last_message_at ? formatTime(row.last_message_at) : ''}
                  </AppText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {row.pinned ? (
                      <Pressable onPress={() => toggleFlag(row, 'pinned')} hitSlop={8}>
                        <Ionicons name="pin" size={13} color={colors.textSecondary} />
                      </Pressable>
                    ) : null}
                    {row.muted ? (
                      <Pressable onPress={() => toggleFlag(row, 'muted')} hitSlop={8}>
                        <Ionicons name="notifications-off-outline" size={14} color={colors.textSecondary} />
                      </Pressable>
                    ) : null}
                    {row.unread > 0 && !row.muted ? (
                      <View
                        style={{
                          minWidth: 22,
                          height: 22,
                          borderRadius: 11,
                          backgroundColor: colors.primary,
                          alignItems: 'center',
                          justifyContent: 'center',
                          paddingHorizontal: 6,
                        }}>
                        <AppText variant="tiny" tone="white" style={{ fontWeight: '700' }}>
                          {row.unread}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
          <AppText variant="tiny" tone="secondary" style={{ marginTop: spacing.lg, opacity: 0.7 }}>
            Tip: tap the pin or bell icons on a row to pin / mute it.
          </AppText>
        </View>
      )}

      {/* Compose FAB */}
      <Pressable
        onPress={() => router.push('/(main)/new-chat')}
        style={{
          position: 'absolute',
          right: spacing.xl,
          bottom: spacing.xl,
          borderRadius: 30,
          overflow: 'hidden',
        }}>
        <LinearGradient
          colors={[...gradient.brand]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: 60,
            height: 60,
            borderRadius: 30,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name="chatbubble-ellipses" size={24} color="#FFFFFF" />
        </LinearGradient>
      </Pressable>
    </Screen>
  );
}
