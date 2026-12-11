import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { AppText } from '@/components/ui/text';
import {
  cancelRequest,
  myFriendCards,
  respondToRequest,
  searchUsers,
  sendFriendRequest,
  type UserCard,
} from '@/lib/friends';
import { startPrivateChat } from '@/lib/chat';
import { colorForId, initialsOf, unblockUser } from '@/lib/profiles';
import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { getSupabase as getSupabaseRaw } from '@/lib/supabase';

type Tab = 'all' | 'requests' | 'blocked';

interface RequestRow {
  id: string;
  direction: 'incoming' | 'outgoing';
  username: string;
  full_name: string;
  avatar_url: string | null;
}

interface BlockedRow {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
}

function Pill({
  label,
  icon,
  variant,
  onPress,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  variant: 'solid' | 'ghost';
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const solid = variant === 'solid';
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        borderRadius: radii.pill,
        backgroundColor: solid ? colors.primary : 'transparent',
        borderWidth: solid ? 0 : 1,
        borderColor: colors.border,
      }}>
      {icon ? <Ionicons name={icon} size={15} color={solid ? '#FFFFFF' : colors.textSecondary} /> : null}
      <AppText variant="caption" tone={solid ? 'white' : 'secondary'}>
        {label}
      </AppText>
    </Pressable>
  );
}

function PersonRow({
  card,
  right,
  onPress,
}: {
  card: { id: string; username: string; full_name: string; avatar_url: string | null };
  right?: ReactNode;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: spacing.md,
        gap: spacing.md,
      }}>
      <Avatar initials={initialsOf(card.full_name)} color={colorForId(card.id)} uri={card.avatar_url} size={46} />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyBold">{card.full_name}</AppText>
        <AppText variant="caption" tone="secondary">
          @{card.username}
        </AppText>
      </View>
      {right}
      {!right ? <Ionicons name="chevron-forward" size={17} color={colors.textSecondary} /> : null}
    </Pressable>
  );
}

export default function Friends() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'blocked' ? 'blocked' : 'all');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<UserCard[]>([]);
  const [requested, setRequested] = useState<Set<string>>(new Set());
  const [friends, setFriends] = useState<UserCard[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [blocked, setBlocked] = useState<BlockedRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const [f, r, b] = await Promise.all([myFriendCards(), loadRequests(), loadBlocked()]);
      setFriends(f);
      setRequests(r);
      setBlocked(b);
    } catch {
      /* keep last data */
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  // live search (debounced — all setState happens inside the timer callback)
  useEffect(() => {
    const q = query.trim();
    const t = setTimeout(async () => {
      if (q.length < 2) {
        setResults([]);
        setSearching(false);
        return;
      }
      setSearching(true);
      try {
        const r = await searchUsers(q);
        setResults(r);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, q.length < 2 ? 0 : 350);
    return () => clearTimeout(t);
  }, [query]);

  async function addFriend(id: string) {
    setNote('');
    try {
      await sendFriendRequest(id);
      setRequested((s) => new Set(s).add(id));
      setRequests(await loadRequests());
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not send the request.');
    }
  }

  const incoming = requests.filter((r) => r.direction === 'incoming');
  const outgoing = requests.filter((r) => r.direction === 'outgoing');

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'all', label: 'All', count: friends.length },
    { key: 'requests', label: 'Requests', count: incoming.length },
    { key: 'blocked', label: 'Blocked' },
  ];

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" testID="screen-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
        <AppText variant="title">Friends</AppText>
      </View>

      {/* Segmented tabs */}
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg }}>
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={{
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm + 2,
                borderRadius: radii.pill,
                backgroundColor: active ? colors.primary : colors.surface,
                borderWidth: 1,
                borderColor: active ? colors.primary : colors.border,
              }}>
              <AppText variant="caption" tone={active ? 'white' : 'secondary'}>
                {t.label}
                {t.count !== undefined && t.count > 0 ? ` ${t.count}` : ''}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {/* Search */}
      <View style={{ marginTop: spacing.lg }}>
        <Input icon="search" placeholder="Search by username or name" value={query} onChangeText={setQuery} autoCapitalize="none" />
      </View>

      {note ? (
        <AppText variant="caption" tone="danger" style={{ marginBottom: spacing.md }}>
          {note}
        </AppText>
      ) : null}

      {/* Search results */}
      {query.trim().length >= 2 ? (
        <>
          <SectionHeader title="People" />
          {searching ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
          ) : results.length === 0 ? (
            <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.lg }}>
              No one found for “{query.trim()}”.
            </AppText>
          ) : (
            results.map((u) => (
              <PersonRow
                key={u.id}
                card={u}
                onPress={() => router.push({ pathname: '/(main)/user/[id]', params: { id: u.id } })}
                right={
                  requested.has(u.id) ? (
                    <Pill label="Requested" variant="ghost" onPress={() => {}} />
                  ) : (
                    <Pill label="Add" icon="person-add-outline" variant="solid" onPress={() => addFriend(u.id)} />
                  )
                }
              />
            ))
          )}
        </>
      ) : tab === 'all' ? (
        <>
          <SectionHeader title={`My Friends${friends.length ? ` (${friends.length})` : ''}`} />
          {busy ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
          ) : friends.length === 0 ? (
            <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.lg }}>
              No friends yet — search for people above and tap Add.
            </AppText>
          ) : (
            friends.map((u) => (
              <PersonRow
                key={u.id}
                card={u}
                onPress={() => router.push({ pathname: '/(main)/user/[id]', params: { id: u.id } })}
                right={
                  <Pressable
                    hitSlop={8}
                    onPress={async () => {
                      try {
                        const convId = await startPrivateChat(u.id);
                        router.push({
                          pathname: '/(main)/chat/[id]',
                          params: { id: convId, name: u.full_name, avatar: u.avatar_url ?? '', otherId: u.id, lastSeen: u.last_seen_at ?? '' },
                        });
                      } catch (e) {
                        setNote(e instanceof Error ? e.message : 'Could not open the chat.');
                      }
                    }}>
                    <Ionicons name="chatbubble-outline" size={21} color={colors.primary} />
                  </Pressable>
                }
              />
            ))
          )}
        </>
      ) : tab === 'requests' ? (
        <>
          <SectionHeader title="Friend Requests" />
          {incoming.length === 0 ? (
            <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.lg }}>
              No incoming requests right now.
            </AppText>
          ) : (
            incoming.map((r) => (
              <PersonRow
                key={r.id}
                card={r}
                onPress={() => router.push({ pathname: '/(main)/user/[id]', params: { id: r.id } })}
                right={
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <Pill
                      label="Accept"
                      variant="solid"
                      onPress={async () => {
                        await respondToRequest(r.id, true);
                        setRequests(await loadRequests());
                        setFriends(await myFriendCards());
                      }}
                    />
                    <Pill
                      label="Decline"
                      variant="ghost"
                      onPress={async () => {
                        await respondToRequest(r.id, false);
                        setRequests(await loadRequests());
                      }}
                    />
                  </View>
                }
              />
            ))
          )}
          {outgoing.length > 0 ? (
            <>
              <SectionHeader title="Sent" />
              {outgoing.map((r) => (
                <PersonRow
                  key={r.id}
                  card={r}
                  right={
                    <Pill
                      label="Cancel"
                      variant="ghost"
                      onPress={async () => {
                        await cancelRequest(r.id);
                        setRequests(await loadRequests());
                      }}
                    />
                  }
                />
              ))}
            </>
          ) : null}
        </>
      ) : (
        <>
          <SectionHeader title="Blocked Users" />
          {blocked.length === 0 ? (
            <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.lg }}>
              You haven’t blocked anyone.
            </AppText>
          ) : (
            blocked.map((b) => (
              <PersonRow
                key={b.id}
                card={b}
                right={
                  <Pill
                    label="Unblock"
                    variant="ghost"
                    onPress={async () => {
                      try {
                        await unblockUser(b.id);
                        setBlocked(await loadBlocked());
                      } catch {
                        /* ignore */
                      }
                    }}
                  />
                }
              />
            ))
          )}
        </>
      )}
    </Screen>
  );
}

async function loadRequests(): Promise<RequestRow[]> {
  const s = getSupabaseRaw();
  if (!s) return [];
  const { data, error } = await s.rpc('pending_request_cards');
  if (error) return [];
  return (data ?? []) as RequestRow[];
}

async function loadBlocked(): Promise<BlockedRow[]> {
  const s = getSupabaseRaw();
  if (!s) return [];
  const { data, error } = await s.rpc('blocked_cards');
  if (error) return [];
  return (data ?? []) as BlockedRow[];
}
