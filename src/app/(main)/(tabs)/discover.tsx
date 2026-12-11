/**
 * Discover tab (mockup F1) — search public groups, category chips,
 * "Friends are here" ranked first, then popular groups. One-tap Join for
 * open groups; tap a row for the F2 preview.
 */
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { type DiscoverGroup, discoverGroups, joinPublicGroup } from '@/lib/groups';

const CATEGORIES = ['All', 'Study', 'Gaming', 'Music', 'Sports', 'Tech'];

function GroupRow({ g, onJoin }: { g: DiscoverGroup; onJoin: () => void }) {
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: spacing.sm }}>
      <Pressable
        testID="discover-row"
        onPress={() =>
          router.push({
            pathname: '/(main)/group/[id]',
            params: {
              id: g.id,
              title: g.title ?? '',
              description: g.description ?? '',
              avatar: g.avatar_url ?? '',
              cover: g.cover_url ?? '',
              rules: g.rules ?? '',
              activity: g.last_activity_at ?? '',
              members: String(g.member_count),
              friends: String(g.friend_count),
              friendMembers: JSON.stringify(g.friend_members ?? []),
            },
          })
        }
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <Avatar initials="" color="#742BEB" uri={g.avatar_url} size={46} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontWeight: '700' }} numberOfLines={1}>{g.title ?? 'Unnamed group'}</AppText>
          <AppText tone="secondary" style={{ fontSize: 12 }} numberOfLines={1}>
            {`${g.member_count.toLocaleString()} members${g.friend_count > 0 ? ` · ${g.friend_count} friend${g.friend_count > 1 ? 's' : ''}` : ''}`}
          </AppText>
        </View>
      </Pressable>
      <Button label="Join" small onPress={onJoin} />
    </Card>
  );
}

export default function Discover() {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [groups, setGroups] = useState<DiscoverGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback((q: string, cat: string) => {
    setLoading(true);
    discoverGroups(q, cat)
      .then((g) => {
        setGroups(g);
        setNote('');
      })
      .catch((e) => setNote(e instanceof Error ? e.message : 'Could not load groups.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load('', 'All'), 0);
    return () => clearTimeout(t);
  }, [load]);

  function onSearchChange(text: string) {
    setQuery(text);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => load(text, category), 400);
  }

  function onCategoryChange(cat: string) {
    setCategory(cat);
    load(query, cat);
  }

  async function handleJoin(g: DiscoverGroup) {
    try {
      await joinPublicGroup(g.id);
      router.push({ pathname: '/(main)/chat/[id]', params: { id: g.id, name: g.title ?? 'Group', avatar: g.avatar_url ?? '', otherId: '', lastSeen: '' } });
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not join that group.');
    }
  }

  const friendGroups = groups.filter((g) => g.friend_count > 0);
  const popular = groups.filter((g) => g.friend_count === 0);

  return (
    <Screen scroll edges={['top']}>
      <AppText variant="title" style={{ marginTop: spacing.lg, marginBottom: spacing.md }}>
        Discover
      </AppText>

      {/* search */}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 10, marginBottom: spacing.md }}>
        <Ionicons name="search" size={18} color={colors.textSecondary} />
        <TextInput
          value={query}
          onChangeText={onSearchChange}
          placeholder="Search groups…"
          placeholderTextColor={colors.textSecondary}
          testID="discover-search"
          style={{ flex: 1, color: colors.text, paddingVertical: 2 }}
        />
      </Card>

      {/* category chips */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md }}>
        {CATEGORIES.map((c) => (
          <Pressable
            key={c}
            testID={`discover-chip-${c}`}
            onPress={() => onCategoryChange(c)}
            style={{
              paddingHorizontal: 13,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: category === c ? colors.primary : colors.inputBg,
              borderWidth: 1,
              borderColor: category === c ? colors.primary : colors.border,
            }}>
            <AppText style={{ fontSize: 12.5, fontWeight: '600', color: category === c ? '#fff' : colors.textSecondary }}>{c}</AppText>
          </Pressable>
        ))}
      </View>

      {note ? (
        <AppText tone="secondary" center style={{ marginBottom: spacing.sm }}>
          {note}
        </AppText>
      ) : null}

      {friendGroups.length > 0 ? (
        <>
          <AppText variant="caption" style={{ fontWeight: '700', marginBottom: spacing.sm }}>
            Friends are here
          </AppText>
          {friendGroups.map((g) => (
            <GroupRow key={g.id} g={g} onJoin={() => handleJoin(g)} />
          ))}
        </>
      ) : null}

      {popular.length > 0 || friendGroups.length > 0 ? (
        <AppText variant="caption" style={{ fontWeight: '700', marginTop: spacing.md, marginBottom: spacing.sm }}>
          Popular near you
        </AppText>
      ) : null}

      {loading && groups.length === 0 ? (
        <AppText tone="secondary" center style={{ marginTop: spacing.xl }}>
          Loading groups…
        </AppText>
      ) : !loading && groups.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: spacing.xxl }}>
          <Ionicons name="compass-outline" size={40} color={colors.textSecondary} />
          <AppText variant="subtitle" style={{ marginTop: spacing.md }}>
            No public groups yet
          </AppText>
          <AppText tone="secondary" center style={{ marginTop: spacing.sm }}>
            Public groups show up here once their owners make them discoverable.
          </AppText>
        </Card>
      ) : (
        popular.map((g) => <GroupRow key={g.id} g={g} onJoin={() => handleJoin(g)} />)
      )}
    </Screen>
  );
}
