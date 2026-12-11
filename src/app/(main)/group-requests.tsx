/** Admin join-request queue (mockup G3), linked from chat info. */
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { mutualFriendsCount } from '@/lib/friends';
import { decideJoinRequest, listJoinRequests, timeAgoLabel, type JoinRequestRow } from '@/lib/groups';
import { colorForId, initialsOf } from '@/lib/profiles';
import { spacing } from '@/theme';

export default function GroupRequestsScreen() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const [rows, setRows] = useState<JoinRequestRow[]>([]);
  const [mutuals, setMutuals] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await listJoinRequests(id);
      setRows(data);
      const counts = await Promise.all(data.map(async (r) => [r.user_id, await mutualFriendsCount(r.user_id).catch(() => 0)] as const));
      setMutuals(Object.fromEntries(counts));
      setNote('');
    } catch (e) { setNote(e instanceof Error ? e.message : 'Could not load requests.'); }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function decide(row: JoinRequestRow, approve: boolean) {
    setBusyId(row.id);
    try {
      await decideJoinRequest(row.id, approve);
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      setNote(approve ? `${row.full_name ?? 'Member'} approved.` : 'Request declined.');
    } catch (e) { setNote(e instanceof Error ? e.message : 'Could not update request.'); }
    finally { setBusyId(''); }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.md }}>
        <IconButton icon="arrow-back" testID="screen-back" onPress={() => router.back()} />
        <AppText variant="title">Join requests</AppText>
        <AppText tone="primary" style={{ fontWeight: '700' }}>{rows.length}</AppText>
      </View>
      {title ? <AppText tone="secondary" style={{ marginBottom: spacing.md }}>{title}</AppText> : null}
      {note ? <AppText tone="secondary" style={{ marginBottom: spacing.sm }}>{note}</AppText> : null}
      {rows.length === 0 ? <Card><AppText tone="secondary" center>No pending requests.</AppText></Card> : rows.map((r) => (
        <Card key={r.id} testID="join-request-row" style={{ marginBottom: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <Avatar initials={initialsOf(r.full_name ?? 'U')} color={colorForId(r.user_id)} uri={r.avatar_url} size={42} />
            <View style={{ flex: 1 }}>
              <AppText style={{ fontWeight: '700' }}>{r.full_name ?? 'Member'}</AppText>
              <AppText tone="secondary" variant="tiny">
                {mutuals[r.user_id] ? `${mutuals[r.user_id]} friends in common · ` : ''}requested {timeAgoLabel(r.created_at)}
              </AppText>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
            <View style={{ flex: 1 }}><Button label={busyId === r.id ? '…' : 'Approve'} disabled={!!busyId} onPress={() => decide(r, true)} testID="request-approve" /></View>
            <View style={{ flex: 1 }}><Button label="Decline" variant="secondary" disabled={!!busyId} onPress={() => decide(r, false)} testID="request-decline" /></View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
