import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { SearchBar } from '@/components/ui/search-bar';
import { AppText } from '@/components/ui/text';
import {
  formatTime,
  isOnline,
  listConversations,
  listGroupMembers,
  listMediaMessages,
  searchMessages,
  setConversationFlags,
  type GroupMember,
  type MediaItem,
  type SearchHit,
} from '@/lib/chat';
import { getRelationship, type Relationship } from '@/lib/friends';
import { blockUser, colorForId, initialsOf, unblockUser } from '@/lib/profiles';
import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function ChatInfo() {
  const { colors } = useTheme();
  const params = useLocalSearchParams();
  const convId = String(params.id);
  const name = params.name ? String(params.name) : 'Chat';
  const avatar = params.avatar ? String(params.avatar) : null;
  const otherId = params.otherId ? String(params.otherId) : '';
  const type: 'private' | 'group' = params.type === 'group' || !otherId ? 'group' : 'private';

  const [media, setMedia] = useState<MediaItem[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [otherUsername, setOtherUsername] = useState('');
  const [otherLastSeen, setOtherLastSeen] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [rel, setRel] = useState<Relationship | null>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const mediaItems = await listMediaMessages(convId);
      setMedia(mediaItems);
      if (type === 'group') {
        setMembers(await listGroupMembers(convId));
      } else {
        const row = (await listConversations()).find((c) => c.conversation_id === convId);
        setMuted(!!row?.muted);
        setOtherUsername(row?.other_username ?? '');
        setOtherLastSeen(row?.other_last_seen ?? null);
        if (otherId) setRel(await getRelationship(otherId));
      }
    } catch {
      /* keep defaults */
    }
  }, [convId, otherId, type]);

  useEffect(() => {
    const t = setTimeout(() => {
      load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function runSearch() {
    const q = query.trim();
    if (!q) return;
    setBusy(true);
    try {
      setHits(await searchMessages(convId, q));
      setSearched(true);
    } catch {
      setNote('Search failed — try again.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleMute() {
    const next = !muted;
    setMuted(next);
    try {
      await setConversationFlags(convId, { muted: next });
    } catch {
      setMuted(!next);
      setNote('Could not change mute.');
    }
  }

  async function toggleBlock() {
    if (!otherId) return;
    setBusy(true);
    setNote('');
    try {
      if (rel?.state === 'blocked_by_me') {
        await unblockUser(otherId);
        setRel({ state: 'none' });
        setNote('Unblocked.');
      } else {
        await blockUser(otherId);
        setRel({ state: 'blocked_by_me' });
        setNote('Blocked — they can no longer message you.');
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not update block.');
    } finally {
      setBusy(false);
    }
  }

  const photos = media.filter((m) => m.media_type === 'image');
  const voices = media.filter((m) => m.media_type === 'voice');

  return (
    <Screen scroll>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
        <AppText variant="subtitle" style={{ marginLeft: spacing.sm }}>
          Chat info
        </AppText>
      </View>

      {/* Identity card */}
      <View style={{ alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.xl }}>
        <Avatar initials={initialsOf(name)} color={colorForId(otherId || convId)} uri={avatar} size={92} />
        <AppText variant="title" style={{ marginTop: spacing.lg }}>
          {name}
        </AppText>
        <AppText variant="caption" tone="secondary" style={{ marginTop: 4 }}>
          {type === 'group'
            ? `Group · ${members.length || '—'} member${members.length === 1 ? '' : 's'}`
            : isOnline(otherLastSeen)
              ? 'online'
              : otherUsername
                ? '@' + otherUsername
                : ''}
        </AppText>
      </View>

      {/* Search in chat */}
      <Card>
        <AppText variant="caption" style={{ marginBottom: spacing.md }}>
          Search in chat
        </AppText>
        <SearchBar
          placeholder={`Search messages with ${name.split(' ')[0]}…`}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={runSearch}
          returnKeyType="search"
          autoCapitalize="none"
        />
        <View style={{ marginTop: spacing.md }}>
          {searched && hits.length === 0 ? (
            <AppText variant="tiny" tone="secondary">
              No messages matched.
            </AppText>
          ) : (
            hits.map((h) => (
              <View
                key={h.id}
                style={{
                  paddingVertical: spacing.sm,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                }}>
                <AppText variant="tiny" tone="secondary">
                  {formatTime(h.created_at)}
                </AppText>
                <AppText variant="caption" numberOfLines={2} style={{ marginTop: 2 }}>
                  {h.content}
                </AppText>
              </View>
            ))
          )}
        </View>
      </Card>

      {/* Media */}
      <Card style={{ marginTop: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md }}>
          <AppText variant="caption">Media</AppText>
          <AppText variant="tiny" tone="secondary">
            {photos.length} photo{photos.length === 1 ? '' : 's'} · {voices.length} voice
          </AppText>
        </View>
        {photos.length === 0 ? (
          <AppText variant="tiny" tone="secondary">
            No photos shared yet.
          </AppText>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {photos.slice(0, 9).map((p) => (
              <View
                key={p.id}
                style={{
                  width: 96,
                  height: 96,
                  borderRadius: radii.md,
                  overflow: 'hidden',
                  backgroundColor: colors.inputBg,
                }}>
                <Avatar initials="PH" color={colors.primary} uri={p.media_url} size={96} />
              </View>
            ))}
          </View>
        )}
      </Card>

      {/* Group members */}
      {type === 'group' ? (
        <Card style={{ marginTop: spacing.lg }}>
          <AppText variant="caption" style={{ marginBottom: spacing.md }}>
            Members ({members.length})
          </AppText>
          {members.map((m) => (
            <View key={m.user_id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, gap: spacing.md }}>
              <Avatar initials={initialsOf(m.full_name ?? 'U')} color={colorForId(m.user_id)} uri={m.avatar_url} size={40} />
              <View style={{ flex: 1 }}>
                <AppText variant="caption">{m.full_name ?? 'Member'}</AppText>
                <AppText variant="tiny" tone="secondary">
                  @{m.username ?? 'user'}
                </AppText>
              </View>
              {m.role !== 'member' ? (
                <View
                  style={{
                    backgroundColor: colors.inputBg,
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.md,
                    paddingVertical: 3,
                  }}>
                  <AppText variant="tiny" tone="primary">
                    {m.role}
                  </AppText>
                </View>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}

      {/* Settings */}
      <Card style={{ marginTop: spacing.lg }}>
        <AppText variant="caption" style={{ marginBottom: spacing.sm }}>
          Settings
        </AppText>
        <Pressable onPress={toggleMute} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md }}>
          <Ionicons name={muted ? 'notifications-off' : 'notifications-outline'} size={20} color={colors.textSecondary} />
          <AppText variant="body" style={{ flex: 1, marginLeft: spacing.md }}>
            Mute notifications
          </AppText>
          <View
            style={{
              width: 46,
              height: 26,
              borderRadius: 13,
              backgroundColor: muted ? colors.primary : colors.inputBg,
              borderWidth: 1,
              borderColor: muted ? colors.primary : colors.border,
              justifyContent: 'center',
              paddingHorizontal: 3,
              alignItems: muted ? 'flex-end' : 'flex-start',
            }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' }} />
          </View>
        </Pressable>
      </Card>

      {/* Danger zone */}
      {type === 'private' && otherId ? (
        <Card style={{ marginTop: spacing.lg, marginBottom: spacing.xxl }}>
          <AppText variant="caption" style={{ marginBottom: spacing.md }}>
            Privacy
          </AppText>
          <Button
            label={rel?.state === 'blocked_by_me' ? `Unblock ${name.split(' ')[0]}` : `Block ${name.split(' ')[0]}`}
            small
            variant="ghost"
            disabled={busy}
            onPress={toggleBlock}
          />
          <AppText variant="tiny" tone="secondary" style={{ marginTop: spacing.sm }}>
            {rel?.state === 'blocked_by_me'
              ? 'They are blocked — no messages can reach you.'
              : 'Blocking stops them from messaging you and hides this chat.'}
          </AppText>
        </Card>
      ) : null}

      {note ? (
        <AppText variant="tiny" tone="secondary" style={{ textAlign: 'center', marginBottom: spacing.xl }}>
          {note}
        </AppText>
      ) : null}
    </Screen>
  );
}
