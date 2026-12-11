/**
 * Group preview (mockup F2) — shown before joining from Discover.
 * Data arrives via params from the discover list (public conversations are
 * not readable by non-members; discover_groups runs security definer).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { joinPublicGroup, requestJoin } from '@/lib/groups';

export default function GroupPreviewScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    id: string;
    title?: string;
    description?: string;
    avatar?: string;
    members?: string;
    friends?: string;
  }>();

  const title = params.title || 'Unnamed group';
  const description = params.description || '';
  const members = Number(params.members ?? '0');
  const friendCount = Number(params.friends ?? '0');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [requested, setRequested] = useState(false);

  async function handleJoin() {
    if (busy) return;
    setBusy(true);
    setNote('');
    try {
      const status = await joinPublicGroup(params.id);
      void status;
      router.replace({ pathname: '/chat/[id]', params: { id: params.id } });
    } catch {
      // not public / not discoverable — fall back to a join request
      try {
        await requestJoin(params.id);
        setRequested(true);
      } catch (e) {
        setNote(e instanceof Error ? e.message : 'Could not join that group.');
        setBusy(false);
      }
    }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" testID="screen-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} />
      </View>

      <View style={{ alignItems: 'center', marginTop: spacing.md }}>
        <Avatar initials="" color="#742BEB" uri={params.avatar || null} size={74} />
        <AppText variant="title" center style={{ marginTop: spacing.md }}>
          {title}
        </AppText>
        <AppText tone="secondary" style={{ marginTop: 4 }}>
          {`Public group · ${members.toLocaleString()} members`}
        </AppText>
      </View>

      {description ? (
        <AppText tone="secondary" center style={{ marginTop: spacing.md, marginHorizontal: spacing.md, lineHeight: 19 }}>
          {description}
        </AppText>
      ) : null}

      {friendCount > 0 ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing.md }}>
          <AppText tone="secondary" style={{ fontSize: 12.5 }}>
            {`${friendCount} ${friendCount === 1 ? 'friend is' : 'friends are'} here`}
          </AppText>
        </Card>
      ) : null}

      <View style={{ marginTop: spacing.lg }}>
        <Button
          label={requested ? 'Request sent' : 'Join group'}
          onPress={handleJoin}
          disabled={busy || requested}
          testID="group-preview-join"
        />
        <AppText tone="secondary" center style={{ marginTop: spacing.sm, fontSize: 12 }}>
          {requested ? 'An admin will review your request.' : 'You can leave anytime'}
        </AppText>
      </View>

      {note ? (
        <AppText tone="secondary" center style={{ marginTop: spacing.sm }}>
          {note}
        </AppText>
      ) : null}

      <View style={{ height: 1, backgroundColor: colors.border, marginVertical: spacing.xl }} />

      <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.sm }}>
        Recent activity
      </AppText>
      <Card>
        <AppText style={{ fontSize: 12, fontWeight: '600' }}>What&apos;s happening inside stays private</AppText>
        <AppText tone="secondary" style={{ fontSize: 11.5, marginTop: 3 }}>
          Posts and chat activity appear after you join.
        </AppText>
      </Card>
    </Screen>
  );
}
