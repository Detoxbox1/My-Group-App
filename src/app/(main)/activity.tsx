/**
 * Activity feed (mockup B4) — read-only digest of follows, reactions and
 * comments from the last week, with inline Follow / Follow-back actions.
 */
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { router } from 'expo-router';

import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { avatarColor, fetchActivity, follow, initialsOf, relTime, type ActivityItem } from '@/lib/feed';

export default function Activity() {
  const { colors } = useTheme();
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setItems(await fetchActivity());
    } catch {
      /* keep */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 120);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <Screen scroll edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg }}>
        <Pressable onPress={() => router.back()} hitSlop={8} testID="activity-back">
          <Ionicons name="arrow-back" size={23} color={colors.text} />
        </Pressable>
        <AppText variant="title" style={{ flex: 1 }}>
          Activity
        </AppText>
        <Ionicons name="time-outline" size={21} color={colors.textSecondary} />
      </View>

      <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.md }}>
        This week
      </AppText>

      {loading ? (
        <AppText tone="secondary" center style={{ marginTop: spacing.xxl }}>
          Loading activity…
        </AppText>
      ) : items.length === 0 ? (
        <Card>
          <AppText variant="bodyBold" center>
            Quiet week
          </AppText>
          <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.sm }}>
            Reactions, comments and new followers will show up here.
          </AppText>
        </Card>
      ) : (
        items.map((it) => (
          <Card
            key={it.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              marginBottom: spacing.sm,
            }}>
            <Pressable onPress={() => router.push({ pathname: '/user/[id]', params: { id: it.actor.id } })}>
              <Avatar
                initials={initialsOf(it.actor.full_name, it.actor.username)}
                color={avatarColor(it.actor.id)}
                uri={it.actor.avatar_url}
                size={38}
              />
            </Pressable>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyBold">{it.text}</AppText>
              <AppText variant="caption" tone="secondary">
                {relTime(it.created_at)} ago
              </AppText>
            </View>
            {it.needsFollowBack ? (
              <Pressable
                testID="follow-back"
                onPress={async () => {
                  try {
                    await follow(it.actor.id);
                    setItems((cur) =>
                      cur.map((x) => (x.id === it.id ? { ...x, needsFollowBack: false } : x)),
                    );
                  } catch {
                    /* ignore */
                  }
                }}
                style={{
                  backgroundColor: colors.primary,
                  borderRadius: 999,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.sm,
                }}>
                <AppText variant="caption" tone="white">
                  Follow back
                </AppText>
              </Pressable>
            ) : it.kind === 'follow' ? (
              <Ionicons name="person-add-outline" size={18} color={colors.textSecondary} />
            ) : null}
          </Card>
        ))
      )}
    </Screen>
  );
}
