/**
 * StoriesRail — the ring row at the top of the Feed tab (mockup A1).
 * Gradient ring = unseen, gray = seen, + on your own ring to add.
 * B2 renders stories; the composer/viewer arrive in B3.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, View } from 'react-native';

import { gradient, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { Avatar } from '@/components/ui/avatar';
import { FadeInView, ScalePressable } from '@/components/ui/motion';
import { AppText } from '@/components/ui/text';
import { avatarColor, initialsOf, type StoryRow } from '@/lib/feed';

interface StoriesRailProps {
  stories: StoryRow[];
  myName: string;
  myUsername: string;
  myAvatar: string | null;
  onAdd?: () => void;
  onOpen?: (authorId: string) => void;
}

interface RailEntry {
  key: string;
  label: string;
  initials: string;
  color: string;
  avatar: string | null;
  unseen: boolean;
  mine: boolean;
  authorId: string;
}

export function StoriesRail({ stories, myName, myUsername, myAvatar, onAdd, onOpen }: StoriesRailProps) {
  const { colors } = useTheme();

  const byAuthor = new Map<string, StoryRow[]>();
  for (const s of stories) {
    const list = byAuthor.get(s.author_id) ?? [];
    list.push(s);
    byAuthor.set(s.author_id, list);
  }

  const myAuthorId = stories.find((s) => s.is_self)?.author_id ?? '';
  const entries: RailEntry[] = [
    {
      key: 'me',
      label: 'Your story',
      initials: initialsOf(myName, myUsername),
      color: avatarColor('me'),
      avatar: myAvatar,
      unseen: false,
      mine: true,
      authorId: myAuthorId,
    },
    ...[...byAuthor.entries()]
      .filter(([id]) => id !== stories.find((s) => s.is_self)?.author_id)
      .map(([id, list]) => ({
        key: id,
        label: list[0].full_name || list[0].username,
        initials: initialsOf(list[0].full_name, list[0].username),
        color: avatarColor(id),
        avatar: list[0].avatar_url,
        unseen: true,
        mine: false,
        authorId: id,
      })),
  ];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingVertical: spacing.md }}>
      {entries.map((e, index) => (
        <FadeInView
          key={e.key}
          delay={Math.min(index, 6) * 36}
          style={{ alignItems: 'center', marginRight: spacing.lg, width: 70 }}>
          <ScalePressable
            testID={e.mine ? 'story-ring-own' : 'story-ring'}
            onPress={() => {
              // ring opens the viewer; with no stories of your own the ring adds one
              if (e.authorId) onOpen?.(e.authorId);
              else onAdd?.();
            }}
            style={{ alignItems: 'center' }}>
            <View style={{ padding: 3, borderRadius: 999 }}>
              {e.unseen ? (
                <LinearGradient
                  colors={[...gradient.brand]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ padding: 2.5, borderRadius: 999 }}>
                  <Avatar initials={e.initials} color={e.color} uri={e.avatar} size={56} />
                </LinearGradient>
              ) : (
                <View style={{ padding: 2.5, borderRadius: 999, borderWidth: 2, borderColor: colors.border }}>
                  <Avatar initials={e.initials} color={e.color} uri={e.avatar} size={56} />
                </View>
              )}
            </View>
            <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ marginTop: 2, maxWidth: 66 }}>
              {e.label}
            </AppText>
          </ScalePressable>
          {e.mine ? (
            <ScalePressable
              testID="story-add"
              onPress={() => onAdd?.()}
              style={{
                position: 'absolute',
                right: 4,
                top: 46,
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: colors.primary,
                borderWidth: 2,
                borderColor: colors.background,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <AppText variant="caption" tone="white" style={{ lineHeight: 14 }}>
                +
              </AppText>
            </ScalePressable>
          ) : null}
        </FadeInView>
      ))}
    </ScrollView>
  );
}
