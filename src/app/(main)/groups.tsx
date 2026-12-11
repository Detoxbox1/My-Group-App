import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { SearchBar } from '@/components/ui/search-bar';
import { SectionHeader } from '@/components/ui/section-header';
import { AppText } from '@/components/ui/text';
import { addGroupMember, createGroup, listConversations, type ConversationRow } from '@/lib/chat';
import { myFriendCards, type UserCard } from '@/lib/friends';
import { colorForId, initialsOf } from '@/lib/profiles';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function Groups() {
  const { colors } = useTheme();
  const [groups, setGroups] = useState<ConversationRow[]>([]);
  const [friends, setFriends] = useState<UserCard[]>([]);
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const [convs, friendList] = await Promise.all([listConversations(), myFriendCards()]);
      setGroups(convs.filter((c) => c.type === 'group'));
      setFriends(friendList);
    } catch {
      /* keep last data */
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleCreate() {
    const name = title.trim();
    if (!name) {
      setNote('Give your group a name first.');
      return;
    }
    setBusy(true);
    setNote('');
    try {
      const convId = await createGroup(name, desc.trim() || undefined);
      for (const userId of selected) {
        await addGroupMember(convId, userId).catch(() => {}); // best effort per member
      }
      setCreateOpen(false);
      setTitle('');
      setDesc('');
      setSelected(new Set());
      await load();
      router.push({ pathname: '/(main)/chat/[id]', params: { id: convId, name, avatar: '', otherId: '', lastSeen: '' } });
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not create the group.');
    } finally {
      setBusy(false);
    }
  }

  const visible = groups.filter((g) => (g.title ?? '').toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <IconButton icon="arrow-back" testID="screen-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
          <AppText variant="title">Groups</AppText>
        </View>
        <IconButton icon="add" onPress={() => setCreateOpen(true)} />
      </View>

      <View style={{ marginTop: spacing.lg }}>
        <SearchBar placeholder="Search groups" value={query} onChangeText={setQuery} autoCapitalize="none" />
      </View>

      {/* Create group CTA */}
      <Pressable style={{ marginTop: spacing.xl }} onPress={() => setCreateOpen(true)}>
        <LinearGradient
          colors={[...gradient.brand]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: radii.lg, padding: spacing.xl, flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="people-circle" size={30} color="#FFFFFF" />
          <View style={{ marginLeft: spacing.lg, flex: 1 }}>
            <AppText variant="subtitle" tone="white">
              Create a Group
            </AppText>
            <AppText variant="tiny" style={{ color: 'rgba(255,255,255,0.8)', marginTop: 2 }}>
              Pick friends and start talking
            </AppText>
          </View>
          <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
        </LinearGradient>
      </Pressable>

      {/* My groups — real */}
      <SectionHeader title="My Groups" />
      <View style={{ gap: spacing.xs }}>
        {visible.length === 0 ? (
          <AppText variant="caption" tone="secondary">
            {groups.length === 0 ? 'No groups yet — create your first one above!' : 'No groups match your search.'}
          </AppText>
        ) : (
          visible.map((g) => (
            <Pressable
              key={g.conversation_id}
              onPress={() =>
                router.push({
                  pathname: '/(main)/chat/[id]',
                  params: {
                    id: g.conversation_id,
                    name: g.title ?? 'Group',
                    avatar: g.avatar_url ?? '',
                    otherId: '',
                    lastSeen: '',
                  },
                })
              }
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md }}>
              <Avatar
                initials={initialsOf(g.title ?? 'Group')}
                color={colorForId(g.conversation_id)}
                uri={g.avatar_url}
                size={50}
              />
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <AppText variant="bodyBold" numberOfLines={1}>
                  {g.title ?? 'Group'}
                </AppText>
                <AppText variant="caption" tone="secondary" numberOfLines={1}>
                  {g.last_message ?? 'Group chat'}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={17} color={colors.textSecondary} />
            </Pressable>
          ))
        )}
      </View>

      {/* Discovery teaser (v1.5) */}
      <SectionHeader title="Discover" badge="v1.5 preview" />
      <View
        style={{
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radii.lg,
          padding: spacing.lg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          marginBottom: spacing.xxl,
        }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: colors.inputBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name="compass" size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="caption">Public group discovery arrives in v1.5</AppText>
          <AppText variant="tiny" tone="secondary" style={{ marginTop: 2 }}>
            Browse and join public groups near you.
          </AppText>
        </View>
      </View>

      {/* Create group modal */}
      <Modal visible={createOpen} transparent animationType="fade" onRequestClose={() => setCreateOpen(false)}>
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.55)',
            justifyContent: 'center',
            padding: spacing.xl,
          }}>
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radii.xl,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.xl,
              maxHeight: '85%',
            }}>
            <AppText variant="bodyBold" style={{ marginBottom: spacing.md }}>
              Create a Group
            </AppText>
            <View
              style={{
                backgroundColor: colors.inputBg,
                borderRadius: radii.lg,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: spacing.lg,
              }}>
              <TextInput
                placeholder="Group name (e.g. Class of 2026)"
                placeholderTextColor={colors.textSecondary}
                value={title}
                onChangeText={setTitle}
                style={{ color: colors.text, fontSize: 15, paddingVertical: spacing.md }}
                maxLength={80}
              />
            </View>

            <View
              style={{
                marginTop: spacing.md,
                borderWidth: 1,
                borderRadius: radii.md,
                borderColor: colors.border,
                paddingHorizontal: spacing.lg,
              }}>
              <TextInput
                placeholder="Description (optional)"
                placeholderTextColor={colors.textSecondary}
                value={desc}
                onChangeText={setDesc}
                style={{ color: colors.text, fontSize: 15, paddingVertical: spacing.md }}
                maxLength={200}
              />
            </View>

            <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>
              Add friends ({selected.size} selected)
            </AppText>
            <ScrollView style={{ maxHeight: 220 }}>
              {friends.length === 0 ? (
                <AppText variant="tiny" tone="secondary">
                  Add some friends first — then they&apos;ll appear here.
                </AppText>
              ) : (
                friends.map((f) => (
                  <Pressable
                    key={f.id}
                    onPress={() => toggle(f.id)}
                    style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, gap: spacing.md }}>
                    <Ionicons
                      name={selected.has(f.id) ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={selected.has(f.id) ? colors.primary : colors.textSecondary}
                    />
                    <Avatar initials={initialsOf(f.full_name)} color={colorForId(f.id)} uri={f.avatar_url} size={36} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption">{f.full_name}</AppText>
                      <AppText variant="tiny" tone="secondary">
                        @{f.username}
                      </AppText>
                    </View>
                  </Pressable>
                ))
              )}
            </ScrollView>

            {note ? (
              <AppText variant="tiny" tone="danger" style={{ marginTop: spacing.md }}>
                {note}
              </AppText>
            ) : null}

            <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.xl }}>
              <View style={{ flex: 1 }}>
                <Button
                  label="Cancel"
                  small
                  variant="ghost"
                  onPress={() => {
                    setCreateOpen(false);
                    setNote('');
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button label={busy ? 'Creating…' : 'Create Group'} small variant="primary" disabled={busy} onPress={handleCreate} />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
