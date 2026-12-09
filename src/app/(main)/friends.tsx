import { router } from 'expo-router';
import { View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { SearchBar } from '@/components/ui/search-bar';
import { SectionHeader } from '@/components/ui/section-header';
import { AppText } from '@/components/ui/text';
import { friendRequests, friends } from '@/data/mock';
import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

const suggestions = [
  { id: 'x1', name: 'Arif Mahmud', username: 'arif.m', initials: 'AM', color: '#00C2D1', online: true, mutual: 5 },
  { id: 'x2', name: 'Rima Das', username: 'rima.d', initials: 'RD', color: '#FF6B6B', online: false, mutual: 2 },
];

export default function Friends() {
  const { colors } = useTheme();
  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg }}>
        <AppText variant="title">Friends</AppText>
        <IconButton icon="person-add-outline" onPress={() => {}} />
      </View>

      <View style={{ marginTop: spacing.lg }}>
        <SearchBar placeholder="Search by name or @username" />
      </View>

      <SectionHeader title="Requests" badge="2" />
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
            <Avatar initials={r.user.initials} color={r.user.color} size={46} online={r.user.online} />
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <AppText variant="bodyBold">{r.user.name}</AppText>
              <AppText variant="tiny" tone="secondary">
                @{r.user.username} · {r.mutual} mutual
              </AppText>
            </View>
            <Button label="Reject" variant="ghost" small style={{ marginRight: spacing.sm }} />
            <Button label="Accept" small />
          </View>
        ))}
      </View>

      <SectionHeader title="People You May Know" />
      <View style={{ gap: spacing.md }}>
        {suggestions.map((s) => (
          <View
            key={s.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.surface,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.md,
            }}>
            <Avatar initials={s.initials} color={s.color} size={46} online={s.online} />
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <AppText variant="bodyBold">{s.name}</AppText>
              <AppText variant="tiny" tone="secondary">
                {s.mutual} mutual friends
              </AppText>
            </View>
            <Button label="Add" variant="secondary" small icon="person-add" />
          </View>
        ))}
      </View>

      <SectionHeader title={`All Friends · ${friends.length}`} />
      <View style={{ gap: spacing.xs }}>
        {friends.map((f) => (
          <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md }}>
            <Avatar initials={f.initials} color={f.color} size={48} online={f.online} />
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <AppText variant="bodyBold">{f.name}</AppText>
              <AppText variant="tiny" tone="secondary">
                @{f.username} · {f.online ? 'Online' : 'Offline'}
              </AppText>
            </View>
            <IconButton
              icon="chatbubble-outline"
              size={38}
              iconSize={17}
              onPress={() => router.push({ pathname: '/(main)/chat/[id]', params: { id: 'c1' } })}
              style={{ marginRight: spacing.sm }}
            />
            <IconButton icon="ellipsis-horizontal" size={38} iconSize={17} />
          </View>
        ))}
      </View>
    </Screen>
  );
}
