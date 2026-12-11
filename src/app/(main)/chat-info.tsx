import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { SearchBar } from '@/components/ui/search-bar';
import { AppText } from '@/components/ui/text';
import {
  addGroupMember,
  deleteGroup,
  formatTime,
  getConversationMeta,
  isOnline,
  leaveGroup,
  listConversations,
  listGroupMembers,
  listMediaMessages,
  removeGroupMember,
  searchMessages,
  setConversationFlags,
  setGroupMemberRole,
  type GroupMember,
  type GroupMeta,
  type MediaItem,
  type SearchHit,
} from '@/lib/chat';
import { getRelationship, searchUsers, type Relationship, type UserCard } from '@/lib/friends';
import { blockUser, colorForId, initialsOf, unblockUser } from '@/lib/profiles';
import { getSupabase } from '@/lib/supabase';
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
  const [meta, setMeta] = useState<GroupMeta | null>(null);
  const [meId, setMeId] = useState('');
  const [memberSheet, setMemberSheet] = useState<GroupMember | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addQuery, setAddQuery] = useState('');
  const [addResults, setAddResults] = useState<UserCard[]>([]);
  const [confirmKind, setConfirmKind] = useState<'leave' | 'delete' | null>(null);

  const load = useCallback(async () => {
    try {
      const mediaItems = await listMediaMessages(convId);
      setMedia(mediaItems);
      const data = (await getSupabase()?.auth.getUser())?.data ?? null;
      setMeId(data?.user?.id ?? '');
      if (type === 'group') {
        setMembers(await listGroupMembers(convId));
        setMeta(await getConversationMeta(convId));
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

  async function refreshGroup() {
    setMembers(await listGroupMembers(convId));
    setMeta(await getConversationMeta(convId));
  }

  async function changeRole(m: GroupMember, role: 'admin' | 'member') {
    setMemberSheet(null);
    setBusy(true);
    try {
      await setGroupMemberRole(convId, m.user_id, role);
      await refreshGroup();
      setNote(role === 'admin' ? `${m.full_name ?? 'Member'} is now an admin.` : `${m.full_name ?? 'Member'} is now a member.`);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not change role.');
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(m: GroupMember) {
    setMemberSheet(null);
    setBusy(true);
    try {
      await removeGroupMember(convId, m.user_id);
      await refreshGroup();
      setNote(`${m.full_name ?? 'Member'} was removed.`);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not remove member.');
    } finally {
      setBusy(false);
    }
  }

  async function runAddSearch() {
    const q = addQuery.trim();
    if (!q) return;
    try {
      const res = await searchUsers(q);
      setAddResults(res.filter((u) => !members.some((m) => m.user_id === u.id)));
    } catch {
      setNote('Search failed — try again.');
    }
  }

  async function addMember(u: UserCard) {
    setAddOpen(false);
    setAddQuery('');
    setAddResults([]);
    setBusy(true);
    try {
      await addGroupMember(convId, u.id);
      await refreshGroup();
      setNote(`${u.full_name ?? u.username ?? 'User'} was added.`);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not add member.');
    } finally {
      setBusy(false);
    }
  }

  async function doLeave() {
    setConfirmKind(null);
    setBusy(true);
    try {
      await leaveGroup(convId);
      router.replace('/groups');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not leave group.');
      setBusy(false);
    }
  }

  async function doDelete() {
    setConfirmKind(null);
    setBusy(true);
    try {
      await deleteGroup(convId);
      router.replace('/groups');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not delete group.');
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
          {members.map((m) => {
            // Owner/admin can manage others; nobody manages the owner.
            const manageable =
              !!meta?.myRole &&
              m.user_id !== meId &&
              m.role !== 'owner' &&
              (meta.myRole === 'owner' || m.role === 'member');
            return (
              <Pressable
                key={m.user_id}
                onPress={() => {
                  if (manageable) setMemberSheet(m);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, gap: spacing.md }}>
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
                {manageable ? <Ionicons name="chevron-down" size={16} color={colors.textSecondary} /> : null}
              </Pressable>
            );
          })}
          {meta?.myRole === 'owner' || meta?.myRole === 'admin' ? (
            <Pressable
              onPress={() => setAddOpen(true)}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.md }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Ionicons name="person-add-outline" size={18} color={colors.primary} />
              </View>
              <AppText variant="caption" tone="primary">
                Add member
              </AppText>
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      {/* Settings */}
      <Card style={{ marginTop: spacing.lg }}>
        <AppText variant="caption" style={{ marginBottom: spacing.sm }}>
          Settings
        </AppText>
        {type === 'group' && (meta?.myRole === 'owner' || meta?.myRole === 'admin') ? (
          <>
            <Pressable
              onPress={() => router.push({ pathname: '/(main)/group-invite', params: { id: convId, title: meta?.title ?? name } })}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Ionicons name="person-add-outline" size={20} color={colors.textSecondary} />
              <AppText variant="body" style={{ flex: 1, marginLeft: spacing.md }}>Invite people</AppText>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => router.push({ pathname: '/(main)/group-requests', params: { id: convId, title: meta?.title ?? name } })}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Ionicons name="people-outline" size={20} color={colors.textSecondary} />
              <AppText variant="body" style={{ flex: 1, marginLeft: spacing.md }}>Join requests</AppText>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </Pressable>
          </>
        ) : null}
        {type === 'group' && meta?.myRole === 'owner' ? (
          <Pressable
            onPress={() => router.push({ pathname: '/(main)/group-transfer', params: { id: convId, title: meta?.title ?? name } })}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Ionicons name="swap-horizontal-outline" size={20} color={colors.textSecondary} />
            <AppText variant="body" style={{ flex: 1, marginLeft: spacing.md }}>Transfer ownership</AppText>
            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
          </Pressable>
        ) : null}
        {type === 'group' && (meta?.myRole === 'owner' || meta?.myRole === 'admin') ? (
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/(main)/group-settings',
                params: {
                  id: convId,
                  title: meta?.title ?? name,
                  description: meta?.description ?? '',
                  rules: meta?.rules ?? '',
                  avatar: meta?.avatarUrl ?? '',
                  cover: meta?.coverUrl ?? '',
                  privacy: meta?.privacy ?? 'private',
                  category: meta?.category ?? '',
                  announcements: meta?.announcementsOnly ? '1' : '',
                },
              })
            }
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Ionicons name="settings-outline" size={20} color={colors.textSecondary} />
            <AppText variant="body" style={{ flex: 1, marginLeft: spacing.md }}>
              Group settings
            </AppText>
            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
          </Pressable>
        ) : null}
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

      {/* Danger zone (groups) */}
      {type === 'group' ? (
        <Card style={{ marginTop: spacing.lg, marginBottom: spacing.xxl }}>
          <AppText variant="caption" style={{ marginBottom: spacing.md }}>
            Group
          </AppText>
          <Button
            label="Leave group"
            small
            variant="ghost"
            disabled={busy}
            onPress={() => setConfirmKind('leave')}
          />
          {meta?.myRole === 'owner' ? (
            <View style={{ marginTop: spacing.md }}>
              <Button
                label="Delete group"
                small
                variant="danger"
                disabled={busy}
                onPress={() => setConfirmKind('delete')}
              />
            </View>
          ) : null}
          <AppText variant="tiny" tone="secondary" style={{ marginTop: spacing.sm }}>
            {meta?.myRole === 'owner'
              ? 'Leaving hands ownership to the earliest admin. Deleting removes the group for everyone.'
              : 'You can leave anytime — the group stays for everyone else.'}
          </AppText>
        </Card>
      ) : null}

      {/* Member actions (owner/admin only) */}
      <Modal visible={!!memberSheet} transparent animationType="fade" onRequestClose={() => setMemberSheet(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}
          onPress={() => setMemberSheet(null)}>
          <Pressable onPress={() => {}}>
            <View
              style={{
                backgroundColor: colors.surface,
                borderTopLeftRadius: radii.xl,
                borderTopRightRadius: radii.xl,
                padding: spacing.xl,
                paddingBottom: spacing.xxxl,
              }}>
              <AppText variant="bodyBold" style={{ marginBottom: spacing.md }}>
                {memberSheet?.full_name ?? 'Member'}
              </AppText>
              {memberSheet && meta?.myRole === 'owner' && memberSheet.role === 'member' ? (
                <Pressable onPress={() => changeRole(memberSheet, 'admin')} style={{ paddingVertical: spacing.md }}>
                  <AppText variant="body" tone="primary">
                    Make admin
                  </AppText>
                </Pressable>
              ) : null}
              {memberSheet && meta?.myRole === 'owner' && memberSheet.role === 'admin' ? (
                <Pressable onPress={() => changeRole(memberSheet, 'member')} style={{ paddingVertical: spacing.md }}>
                  <AppText variant="body">
                    Remove admin
                  </AppText>
                </Pressable>
              ) : null}
              {memberSheet && (meta?.myRole === 'owner' || memberSheet.role === 'member') ? (
                <Pressable onPress={() => removeMember(memberSheet)} style={{ paddingVertical: spacing.md }}>
                  <AppText variant="body" tone="danger">
                    Remove from group
                  </AppText>
                </Pressable>
              ) : null}
              <Pressable onPress={() => setMemberSheet(null)} style={{ paddingVertical: spacing.md }}>
                <AppText variant="body" tone="secondary">
                  Cancel
                </AppText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Add member */}
      <Modal visible={addOpen} transparent animationType="fade" onRequestClose={() => setAddOpen(false)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}
          onPress={() => setAddOpen(false)}>
          <Pressable onPress={() => {}}>
            <View
              style={{
                backgroundColor: colors.surface,
                borderTopLeftRadius: radii.xl,
                borderTopRightRadius: radii.xl,
                padding: spacing.xl,
                paddingBottom: spacing.xxxl,
                maxHeight: 520,
              }}>
              <AppText variant="bodyBold" style={{ marginBottom: spacing.md }}>
                Add member
              </AppText>
              <SearchBar
                placeholder="Search by username…"
                value={addQuery}
                onChangeText={setAddQuery}
                onSubmitEditing={runAddSearch}
                returnKeyType="search"
                autoCapitalize="none"
              />
              {addResults.map((u) => (
                <Pressable
                  key={u.id}
                  onPress={() => addMember(u)}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.md }}>
                  <Avatar initials={initialsOf(u.full_name ?? 'U')} color={colorForId(u.id)} uri={u.avatar_url ?? null} size={36} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="caption">{u.full_name ?? 'User'}</AppText>
                    <AppText variant="tiny" tone="secondary">
                      @{u.username ?? 'user'}
                    </AppText>
                  </View>
                  <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
                </Pressable>
              ))}
              {addQuery.trim() && addResults.length === 0 ? (
                <AppText variant="tiny" tone="secondary" style={{ marginTop: spacing.md }}>
                  No users found.
                </AppText>
              ) : null}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Dialog
        visible={confirmKind === 'leave'}
        icon="exit-outline"
        title="Leave this group?"
        message={
          meta?.myRole === 'owner'
            ? 'You are the owner — ownership passes to the earliest admin (or member) before you go.'
            : 'You will stop receiving messages from this group.'
        }
        confirmLabel="Leave"
        danger
        onClose={() => setConfirmKind(null)}
        onConfirm={doLeave}
      />
      <Dialog
        visible={confirmKind === 'delete'}
        icon="trash-outline"
        title="Delete this group?"
        message="Every message and membership is removed for everyone. This cannot be undone."
        confirmLabel="Delete"
        danger
        onClose={() => setConfirmKind(null)}
        onConfirm={doDelete}
      />

      {note ? (
        <AppText variant="tiny" tone="secondary" style={{ textAlign: 'center', marginBottom: spacing.xl }}>
          {note}
        </AppText>
      ) : null}
    </Screen>
  );
}
