import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { SearchBar } from '@/components/ui/search-bar';
import { SectionHeader } from '@/components/ui/section-header';
import { StoryCircle } from '@/components/ui/story-circle';
import { AppText } from '@/components/ui/text';
import { chats, friendRequests, friends, me, notifications, stories } from '@/data/mock';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function Home() {
  const { colors } = useTheme();
  const quickActions: {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    sub: string;
    go: '/(main)/chats' | '/(main)/groups';
  }[] = [
    { icon: 'chatbubble-ellipses', title: 'New Chat', sub: 'Message a friend', go: '/(main)/chats' },
    { icon: 'people-circle', title: 'Create Group', sub: 'Start a conversation', go: '/(main)/groups' },
  ];

  return (
    <Screen scroll>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <Pressable onPress={() => router.push('/(main)/profile')}>
          <Avatar initials={me.initials} color={me.color} size={46} online />
        </Pressable>
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <AppText variant="caption" tone="secondary">
            Good morning 👋
          </AppText>
          <AppText variant="heading">{me.name}</AppText>
        </View>
        <IconButton icon="notifications-outline" badge onPress={() => {}} style={{ marginRight: spacing.md }} />
        <IconButton icon="settings-outline" onPress={() => router.push('/(main)/profile')} />
      </View>

      {/* Search */}
      <View style={{ marginTop: spacing.xl }}>
        <SearchBar placeholder="Search people, groups, messages" />
      </View>

      {/* Quick actions */}
      <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.xl }}>
        {quickActions.map((a) => (
          <Pressable key={a.title} style={{ flex: 1 }} onPress={() => router.push(a.go)}>
            <LinearGradient
              colors={[...gradient.brand]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ borderRadius: radii.lg, padding: spacing.lg }}>
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: 'rgba(255,255,255,0.22)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Ionicons name={a.icon} size={20} color="#FFFFFF" />
              </View>
              <AppText variant="subtitle" tone="white" style={{ marginTop: spacing.md }}>
                {a.title}
              </AppText>
              <AppText variant="tiny" tone="white" style={{ opacity: 0.85, marginTop: 2 }}>
                {a.sub}
              </AppText>
            </LinearGradient>
          </Pressable>
        ))}
      </View>

      {/* Stories */}
      <SectionHeader title="Stories" badge="v1.5 preview" actionLabel="See all" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.xl }} contentContainerStyle={{ paddingHorizontal: spacing.xl }}>
        {stories.map((s) => (
          <StoryCircle key={s.id} user={s.user} hasNew={s.hasNew} mine={s.mine} />
        ))}
      </ScrollView>

      {/* Friend requests */}
      <SectionHeader title="Friend Requests" actionLabel="See all" onAction={() => router.push('/(main)/friends')} />
      <View style={{ gap: spacing.md }}>
        {friendRequests.map((r) => (
          <View
            key={r.user.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.surface,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.md,
            }}>
            <Avatar initials={r.user.initials} color={r.user.color} size={44} online={r.user.online} />
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <AppText variant="bodyBold">{r.user.name}</AppText>
              <AppText variant="tiny" tone="secondary">
                {r.mutual} mutual friends
              </AppText>
            </View>
            <Button label="Reject" variant="ghost" small style={{ marginRight: spacing.sm }} />
            <Button label="Accept" small onPress={() => router.push('/(main)/friends')} />
          </View>
        ))}
      </View>

      {/* Recent chats */}
      <SectionHeader title="Recent Chats" actionLabel="See all" onAction={() => router.push('/(main)/chats')} />
      <View style={{ gap: spacing.xs }}>
        {chats.slice(0, 4).map((c) => (
          <Pressable
            key={c.id}
            onPress={() => router.push({ pathname: '/(main)/chat/[id]', params: { id: c.id } })}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md }}>
            <Avatar initials={c.user.initials} color={c.user.color} size={50} online={c.user.online} />
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <AppText variant="bodyBold" numberOfLines={1} style={{ flex: 1 }}>
                  {c.user.name}
                </AppText>
                <AppText variant="tiny" tone={c.unread ? 'primary' : 'secondary'}>
                  {c.time}
                </AppText>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                {c.typing ? (
                  <AppText variant="caption" tone="primary" style={{ flex: 1 }}>
                    typing…
                  </AppText>
                ) : (
                  <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ flex: 1 }}>
                    {c.lastMessage}
                  </AppText>
                )}
                {c.unread ? <Badge count={c.unread} /> : null}
              </View>
            </View>
          </Pressable>
        ))}
      </View>

      {/* Online now */}
      <SectionHeader title="Online Now" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.xl }} contentContainerStyle={{ paddingHorizontal: spacing.xl }}>
        {friends
          .filter((f) => f.online)
          .map((f) => (
            <View key={f.id} style={{ alignItems: 'center', marginRight: spacing.lg, width: 64 }}>
              <Avatar initials={f.initials} color={f.color} size={54} online />
              <AppText variant="tiny" tone="secondary" numberOfLines={1} style={{ marginTop: 4 }}>
                {f.name.split(' ')[0]}
              </AppText>
            </View>
          ))}
      </ScrollView>

      {/* Notifications */}
      <SectionHeader title="Notifications" actionLabel="See all" />
      <View style={{ gap: spacing.md }}>
        {notifications.slice(0, 3).map((n) => (
          <View key={n.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Ionicons name={n.icon as keyof typeof Ionicons.glyphMap} size={18} color={n.color} />
            </View>
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <AppText variant="caption">{n.text}</AppText>
            </View>
            <AppText variant="tiny" tone="secondary">
              {n.time}
            </AppText>
          </View>
        ))}
      </View>
    </Screen>
  );
}
