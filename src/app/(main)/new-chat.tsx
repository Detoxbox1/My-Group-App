import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { startPrivateChat } from '@/lib/chat';
import { myFriendCards, type UserCard } from '@/lib/friends';
import { colorForId, initialsOf } from '@/lib/profiles';
import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function NewChat() {
  const { colors } = useTheme();
  const [friends, setFriends] = useState<UserCard[]>([]);
  const [busy, setBusy] = useState(true);
  const [note, setNote] = useState('');

  useEffect(() => {
    (async () => {
      try {
        setFriends(await myFriendCards());
      } catch {
        /* empty list */
      } finally {
        setBusy(false);
      }
    })();
  }, []);

  async function open(f: UserCard) {
    setNote('');
    try {
      const convId = await startPrivateChat(f.id);
      router.replace({
        pathname: '/(main)/chat/[id]',
        params: { id: convId, name: f.full_name, avatar: f.avatar_url ?? '', otherId: f.id, lastSeen: f.last_seen_at ?? '' },
      });
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not start the chat.');
    }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
        <AppText variant="heading" style={{ marginLeft: spacing.md }}>
          New Chat
        </AppText>
      </View>

      <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>
        Pick a friend to start a private conversation
      </AppText>

      {busy ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxl }} />
      ) : friends.length === 0 ? (
        <View style={{ alignItems: 'center', marginTop: spacing.xxxl }}>
          <Ionicons name="people-outline" size={48} color={colors.textSecondary} />
          <AppText variant="heading" style={{ marginTop: spacing.lg }}>
            No friends yet
          </AppText>
          <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.sm, maxWidth: 260 }}>
            Add friends first (Friends tab → search → Add), then chat with them here.
          </AppText>
          <Pressable
            onPress={() => router.push('/(main)/friends')}
            style={{
              marginTop: spacing.xl,
              paddingHorizontal: spacing.xl,
              paddingVertical: spacing.md,
              borderRadius: radii.pill,
              backgroundColor: colors.primary,
            }}>
            <AppText variant="caption" tone="white">
              Find friends
            </AppText>
          </Pressable>
        </View>
      ) : (
        friends.map((f) => (
          <Pressable
            key={f.id}
            onPress={() => open(f)}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.md }}>
            <Avatar initials={initialsOf(f.full_name)} color={colorForId(f.id)} uri={f.avatar_url} size={48} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyBold">{f.full_name}</AppText>
              <AppText variant="caption" tone="secondary">
                @{f.username}
              </AppText>
            </View>
            <Ionicons name="chatbubble-outline" size={20} color={colors.primary} />
          </Pressable>
        ))
      )}

      {note ? (
        <AppText variant="caption" tone="danger" style={{ marginTop: spacing.lg }}>
          {note}
        </AppText>
      ) : null}
    </Screen>
  );
}
