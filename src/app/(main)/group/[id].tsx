/**
 * Group preview (mockup F2) — public metadata comes from discover_groups
 * (security definer); recent activity is timestamp-only so private chat text
 * never leaks to non-members.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { timeAgoLabel, joinPublicGroup, requestJoin } from '@/lib/groups';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

interface FriendFace {
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
}

export default function GroupPreviewScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    id: string;
    title?: string;
    description?: string;
    avatar?: string;
    cover?: string;
    rules?: string;
    activity?: string;
    members?: string;
    friends?: string;
    friendMembers?: string;
  }>();

  const title = params.title || 'Unnamed group';
  const description = params.description || '';
  const rules = params.rules || '';
  const members = Number(params.members ?? '0');
  const friendCount = Number(params.friends ?? '0');
  const activity = params.activity || '';
  let friendMembers: FriendFace[] = [];
  try { friendMembers = JSON.parse(params.friendMembers ?? '[]') as FriendFace[]; } catch { friendMembers = []; }

  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [requested, setRequested] = useState(false);

  async function handleJoin() {
    if (busy) return;
    setBusy(true);
    setNote('');
    try {
      await joinPublicGroup(params.id);
      router.replace({ pathname: '/chat/[id]', params: { id: params.id } });
    } catch {
      // A public group may have been switched to private since discovery loaded.
      try {
        await requestJoin(params.id);
        setRequested(true);
      } catch (e) {
        setNote(e instanceof Error ? e.message : 'Could not join that group.');
        setBusy(false);
      }
    }
  }

  const friendNames = friendMembers.map((f) => f.full_name).filter((n): n is string => !!n).slice(0, 3);

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" testID="screen-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} />
      </View>

      {params.cover ? (
        <Image source={{ uri: params.cover }} resizeMode="cover" style={{ width: '100%', height: 142, borderRadius: 18, marginTop: spacing.md }} />
      ) : (
        <View style={{ height: 88, borderRadius: 18, marginTop: spacing.md, backgroundColor: colors.surfaceAlt }} />
      )}

      <View style={{ alignItems: 'center', marginTop: -28 }}>
        <Avatar initials="" color="#742BEB" uri={params.avatar || null} size={74} />
        <AppText variant="title" center style={{ marginTop: spacing.md }}>{title}</AppText>
        <AppText tone="secondary" style={{ marginTop: 4 }}>{`Public group · ${members.toLocaleString()} members`}</AppText>
      </View>

      {description ? (
        <AppText tone="secondary" center style={{ marginTop: spacing.md, marginHorizontal: spacing.md, lineHeight: 19 }}>{description}</AppText>
      ) : null}

      {friendCount > 0 ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {friendMembers.slice(0, 3).map((f, i) => (
              <View key={`${f.username ?? 'friend'}-${i}`} style={{ marginLeft: i ? -9 : 0, borderWidth: 2, borderColor: colors.surface, borderRadius: 999 }}>
                <Avatar initials={f.full_name?.slice(0, 1) ?? 'F'} color="#2ED573" uri={f.avatar_url} size={30} />
              </View>
            ))}
          </View>
          <AppText tone="secondary" style={{ flex: 1, fontSize: 12.5 }}>
            {friendNames.length ? `${friendNames.join(', ')}${friendCount > friendNames.length ? ` and ${friendCount - friendNames.length} more` : ''} ${friendCount === 1 ? 'is' : 'are'} here` : `${friendCount} ${friendCount === 1 ? 'friend is' : 'friends are'} here`}
          </AppText>
        </Card>
      ) : null}

      <View style={{ marginTop: spacing.lg }}>
        <Button label={requested ? 'Request sent' : 'Join group'} onPress={handleJoin} disabled={busy || requested} testID="group-preview-join" />
        <AppText tone="secondary" center style={{ marginTop: spacing.sm, fontSize: 12 }}>{requested ? 'An admin will review your request.' : 'You can leave anytime'}</AppText>
      </View>

      {note ? <AppText tone="secondary" center style={{ marginTop: spacing.sm }}>{note}</AppText> : null}

      <View style={{ height: 1, backgroundColor: colors.border, marginVertical: spacing.xl }} />
      <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.sm }}>Group rules</AppText>
      <Card>
        <AppText tone={rules ? 'text' : 'secondary'} style={{ lineHeight: 19 }}>{rules || 'No rules have been added yet.'}</AppText>
      </Card>

      <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>Recent activity</AppText>
      <Card>
        <AppText style={{ fontSize: 12, fontWeight: '600' }}>{activity ? `Active ${timeAgoLabel(activity)}` : 'No recent activity yet'}</AppText>
        <AppText tone="secondary" style={{ fontSize: 11.5, marginTop: 3 }}>Only activity time is previewed here; chat messages remain member-only.</AppText>
      </Card>
    </Screen>
  );
}
