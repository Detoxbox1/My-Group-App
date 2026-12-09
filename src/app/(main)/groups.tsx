import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { SearchBar } from '@/components/ui/search-bar';
import { SectionHeader } from '@/components/ui/section-header';
import { AppText } from '@/components/ui/text';
import { groups } from '@/data/mock';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

const discover = [
  { id: 'd1', name: 'Flutter Bangladesh', members: 1200, initials: 'FB', color: '#00C2D1' },
  { id: 'd2', name: 'Photography Lovers', members: 860, initials: 'PL', color: '#FF6B6B' },
];

export default function Groups() {
  const { colors } = useTheme();
  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg }}>
        <AppText variant="title">Groups</AppText>
        <IconButton icon="add" onPress={() => {}} />
      </View>

      <View style={{ marginTop: spacing.lg }}>
        <SearchBar placeholder="Search groups" />
      </View>

      {/* Create group CTA */}
      <Pressable style={{ marginTop: spacing.xl }} onPress={() => {}}>
        <LinearGradient
          colors={[...gradient.brand]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: radii.lg, padding: spacing.xl, flexDirection: 'row', alignItems: 'center' }}>
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: 'rgba(255,255,255,0.22)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Ionicons name="people-circle" size={26} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: spacing.lg }}>
            <AppText variant="subtitle" tone="white">
              Create a new group
            </AppText>
            <AppText variant="tiny" tone="white" style={{ opacity: 0.85, marginTop: 2 }}>
              Name, photo, members — you&apos;re the owner
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
        </LinearGradient>
      </Pressable>

      <SectionHeader title="My Groups" actionLabel="Manage" />
      <View style={{ gap: spacing.xs }}>
        {groups.map((g) => (
          <Pressable
            key={g.id}
            onPress={() => router.push({ pathname: '/(main)/chat/[id]', params: { id: g.id } })}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: radii.md,
                backgroundColor: g.color,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <AppText variant="subtitle" tone="white">
                {g.initials}
              </AppText>
            </View>
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <AppText variant="bodyBold" numberOfLines={1} style={{ flex: 1 }}>
                  {g.name}
                </AppText>
                <AppText variant="tiny" tone={g.unread ? 'primary' : 'secondary'}>
                  {g.time}
                </AppText>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ flex: 1 }}>
                  {g.lastMessage}
                </AppText>
              </View>
              <AppText variant="tiny" tone="secondary" style={{ marginTop: 2 }}>
                {g.members} members
              </AppText>
            </View>
            {g.unread ? (
              <View
                style={{
                  minWidth: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 6,
                  marginLeft: spacing.sm,
                }}>
                <AppText variant="tiny" tone="white" style={{ fontWeight: '700' }}>
                  {g.unread}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>

      <SectionHeader title="Discover Public Groups" />
      <View style={{ gap: spacing.md }}>
        {discover.map((d) => (
          <View
            key={d.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.surface,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.md,
            }}>
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: radii.md,
                backgroundColor: d.color,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <AppText variant="bodyBold" tone="white">
                {d.initials}
              </AppText>
            </View>
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <AppText variant="bodyBold">{d.name}</AppText>
              <AppText variant="tiny" tone="secondary">
                {d.members.toLocaleString()} members
              </AppText>
            </View>
            <Button label="Join" variant="secondary" small />
          </View>
        ))}
      </View>
    </Screen>
  );
}
