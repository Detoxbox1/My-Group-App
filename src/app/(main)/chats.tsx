import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { SearchBar } from '@/components/ui/search-bar';
import { SectionHeader } from '@/components/ui/section-header';
import { AppText } from '@/components/ui/text';
import { chats, type MockChat } from '@/data/mock';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

function ChatRow({ c }: { c: MockChat }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/(main)/chat/[id]', params: { id: c.id } })}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md }}>
      <Avatar initials={c.user.initials} color={c.user.color} size={52} online={c.user.online} />
      <View style={{ flex: 1, marginLeft: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <AppText variant="bodyBold" numberOfLines={1} style={{ flex: 1 }}>
            {c.user.name}
          </AppText>
          <AppText variant="tiny" tone={c.unread ? 'primary' : 'secondary'}>
            {c.time}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
          {c.typing ? (
            <AppText variant="caption" tone="primary" style={{ flex: 1 }}>
              typing…
            </AppText>
          ) : (
            <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ flex: 1 }}>
              {c.lastMessage}
            </AppText>
          )}
          {c.muted ? <Ionicons name="notifications-off-outline" size={14} color={colors.textSecondary} style={{ marginRight: 6 }} /> : null}
          {c.unread ? <Badge count={c.unread} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function Chats() {
  const pinned = chats.filter((c) => c.pinned);
  const rest = chats.filter((c) => !c.pinned);
  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg }}>
        <AppText variant="title">Chats</AppText>
        <IconButton icon="create-outline" onPress={() => router.push('/(main)/friends')} />
      </View>

      <View style={{ marginTop: spacing.lg }}>
        <SearchBar placeholder="Search messages" />
      </View>

      <SectionHeader title="Pinned" />
      <View>
        {pinned.map((c) => (
          <ChatRow key={c.id} c={c} />
        ))}
      </View>

      <SectionHeader title="All Chats" />
      <View>
        {rest.map((c) => (
          <ChatRow key={c.id} c={c} />
        ))}
      </View>
    </Screen>
  );
}
