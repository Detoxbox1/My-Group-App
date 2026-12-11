/** Join group by invite link (mockup G2). `/j/CODE` is the public shared URL. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { getInviteDetails, joinByInvite, type InviteDetails } from '@/lib/groups';
import { spacing } from '@/theme';

export default function JoinByInviteScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const [details, setDetails] = useState<InviteDetails | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    getInviteDetails(code).then((d) => { if (live) setDetails(d); }).catch((e) => {
      if (live) setError(e instanceof Error ? e.message : 'Could not load this invite.');
    });
    return () => { live = false; };
  }, [code]);

  async function join() {
    setBusy(true);
    setError('');
    try {
      const result = await joinByInvite(code);
      setStatus(result);
      if (result === 'joined' || result === 'already_member') {
        router.replace({ pathname: '/chat/[id]', params: { id: details?.conversation_id ?? '' } });
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not join this group.'); }
    finally { setBusy(false); }
  }

  return (
    <Screen scroll>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: spacing.xxxl }}>
        <Avatar initials="" color="#742BEB" uri={details?.avatar_url ?? null} size={82} />
        {!details ? (
          <AppText tone="secondary" center style={{ marginTop: spacing.lg }}>{error || 'Loading invite…'}</AppText>
        ) : !details.found ? (
          <Card style={{ marginTop: spacing.lg, alignItems: 'center' }}>
            <AppText variant="subtitle">This invite link is no longer valid</AppText>
            <AppText tone="secondary" center style={{ marginTop: spacing.sm }}>Ask a group admin for a new link.</AppText>
          </Card>
        ) : (
          <>
            <AppText variant="title" center style={{ marginTop: spacing.lg }}>You&apos;re invited!</AppText>
            <AppText tone="secondary" center style={{ marginTop: spacing.sm }}>Open invite link · join this group</AppText>
            <AppText variant="subtitle" center style={{ marginTop: spacing.md }}>{details.title ?? 'Group'}</AppText>
            <AppText tone="secondary" center>{`${(details.member_count ?? 0).toLocaleString()} members`}</AppText>
            {details.description ? <AppText tone="secondary" center style={{ marginTop: spacing.md, lineHeight: 19 }}>{details.description}</AppText> : null}
            <Card style={{ marginTop: spacing.lg, width: '100%' }}>
              <AppText tone="secondary" center>By joining, you agree to follow the group rules. You can leave anytime.</AppText>
            </Card>
            {status === 'requested' ? (
              <AppText tone="secondary" center style={{ marginTop: spacing.lg }}>Request sent — an admin will review it.</AppText>
            ) : (
              <View style={{ width: '100%', marginTop: spacing.lg }}>
                <Button label={busy ? 'Joining…' : 'Join group'} onPress={join} disabled={busy} testID="invite-join" />
                <Button label="No thanks" variant="ghost" style={{ marginTop: spacing.sm }} onPress={() => router.replace('/groups')} />
              </View>
            )}
          </>
        )}
        {error ? <AppText tone="secondary" center style={{ marginTop: spacing.md }}>{error}</AppText> : null}
      </View>
    </Screen>
  );
}
