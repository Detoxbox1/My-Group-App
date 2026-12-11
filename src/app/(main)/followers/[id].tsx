/**
 * Followers / Following list (mockup E2) — two tabs, per-row action
 * button with states: Friends / Following / Follow.
 */
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { router, useLocalSearchParams } from 'expo-router';

import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { Avatar } from '@/components/ui/avatar';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { useAuth } from '@/auth/AuthProvider';
import {
  areFriends,
  avatarColor,
  follow,
  followList,
  initialsOf,
  isFollowing,
  unfollow,
  type ProfileBrief,
} from '@/lib/feed';

interface Row extends ProfileBrief {
  state: 'friends' | 'following' | 'follow';
}

export default function Followers() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const user = session?.user;
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const [which, setWhich] = useState<'followers' | 'following'>(tab === 'following' ? 'following' : 'followers');
  const [rows, setRows] = useState<Row[]>([]);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const list = await followList(id, which);
      const enriched: Row[] = await Promise.all(
        list.map(async (p) => {
          const [fri, fol] = await Promise.all([areFriends(p.id), isFollowing(p.id)]);
          return { ...p, state: fri ? 'friends' : fol ? 'following' : 'follow' };
        }),
      );
      setRows(enriched);
    } catch {
      /* keep */
    }
  }, [id, which]);

  useEffect(() => {
    const t = setTimeout(load, 120);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <Screen scroll edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md }}>
        <Pressable onPress={() => router.back()} hitSlop={8} testID="followers-back">
          <Ionicons name="arrow-back" size={23} color={colors.text} />
        </Pressable>
        <AppText variant="title">Connections</AppText>
      </View>

      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border }}>
        {(['followers', 'following'] as const).map((w) => (
          <Pressable
            key={w}
            testID={`tab-${w}`}
            onPress={() => setWhich(w)}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: spacing.md,
              borderBottomWidth: 2,
              borderBottomColor: which === w ? colors.primary : 'transparent',
            }}>
            <AppText variant="bodyBold" tone={which === w ? 'primary' : 'secondary'}>
              {w === 'followers' ? 'Followers' : 'Following'}
            </AppText>
          </Pressable>
        ))}
      </View>

      {rows.map((r) => (
        <View
          key={r.id}
          testID="follow-row"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            backgroundColor: colors.surface,
            borderRadius: radii.lg,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing.md,
            marginTop: spacing.sm,
          }}>
          <Pressable
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 }}
            onPress={() => router.push({ pathname: '/user/[id]', params: { id: r.id } })}>
            <Avatar initials={initialsOf(r.full_name, r.username)} color={avatarColor(r.id)} uri={r.avatar_url} size={38} />
            <View>
              <AppText variant="bodyBold">{r.full_name || r.username}</AppText>
              <AppText variant="caption" tone="secondary">
                @{r.username}
              </AppText>
            </View>
          </Pressable>
          {r.id === user?.id ? null : (
            <Pressable
              testID="row-action"
              onPress={async () => {
                try {
                  if (r.state === 'following') await unfollow(r.id);
                  else if (r.state === 'follow') await follow(r.id);
                  else return;
                  setRows((cur) =>
                    cur.map((x) =>
                      x.id === r.id
                        ? { ...x, state: x.state === 'following' ? 'follow' : x.state === 'follow' ? 'following' : x.state }
                        : x,
                    ),
                  );
                } catch {
                  /* ignore */
                }
              }}
              style={{
                borderRadius: 999,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                borderWidth: 1,
                borderColor: r.state === 'follow' ? 'transparent' : colors.border,
                backgroundColor: r.state === 'follow' ? colors.primary : 'transparent',
              }}>
              <AppText variant="caption" tone={r.state === 'follow' ? 'white' : 'secondary'}>
                {r.state === 'friends' ? 'Friends' : r.state === 'following' ? 'Following' : 'Follow'}
              </AppText>
            </Pressable>
          )}
        </View>
      ))}
    </Screen>
  );
}
