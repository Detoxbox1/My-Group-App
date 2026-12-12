/** Calls tab — recent 1:1 voice/video history. */
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { getProfileCard } from '@/lib/friends';
import { startCall, type CallHistoryItem, listCallHistory } from '@/lib/calls';
import { colorForId, initialsOf } from '@/lib/profiles';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

interface Row extends CallHistoryItem { other_name: string; other_avatar: string | null }

function historyText(call: CallHistoryItem): string {
  if (call.status === 'missed') return 'Missed call';
  if (call.status === 'declined') return call.direction === 'outgoing' ? 'Declined' : 'You declined';
  if (call.status === 'failed') return 'Call failed';
  return call.direction === 'incoming' ? 'Incoming call' : 'Outgoing call';
}

export default function Calls() {
  const { colors } = useTheme();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [redialing, setRedialing] = useState('');

  const load = useCallback(async () => {
    try {
      const calls = await listCallHistory();
      const decorated = await Promise.all(calls.map(async (call) => {
        const profile = await getProfileCard(call.other_id).catch(() => null);
        return { ...call, other_name: profile?.full_name ?? profile?.username ?? 'My Group member', other_avatar: profile?.avatar_url ?? null };
      }));
      setRows(decorated);
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load call history.'); }
    finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]));

  async function redial(call: Row) {
    if (redialing) return;
    setRedialing(call.id);
    try {
      const next = await startCall(call.conversation_id, call.other_id, call.mode);
      router.push({ pathname: '/(main)/call/[id]', params: { id: next.id } });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start call.'); }
    finally { setRedialing(''); }
  }

  return (
    <Screen scroll edges={['top']}>
      <AppText variant="title" style={{ marginTop: spacing.lg, marginBottom: spacing.lg }}>Calls</AppText>
      {error ? <AppText tone="danger" style={{ marginBottom: spacing.md }}>{error}</AppText> : null}
      {loading ? <AppText tone="secondary" center style={{ marginTop: spacing.xl }}>Loading call history…</AppText> : null}
      {!loading && rows.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: spacing.xxxl }}>
          <Ionicons name="call-outline" size={44} color={colors.textSecondary} />
          <AppText variant="subtitle" style={{ marginTop: spacing.md }}>No calls yet</AppText>
          <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.sm }}>Voice and video calls with your friends will appear here.</AppText>
        </Card>
      ) : null}
      {rows.map((call) => (
        <Card key={call.id} testID="call-history-row" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm }}>
          <Pressable
            onPress={() => router.push({ pathname: '/(main)/chat/[id]', params: { id: call.conversation_id, name: call.other_name, avatar: call.other_avatar ?? '', otherId: call.other_id, lastSeen: '' } })}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar initials={initialsOf(call.other_name)} color={colorForId(call.other_id)} uri={call.other_avatar} size={46} />
            <View style={{ flex: 1 }}>
              <AppText style={{ fontWeight: '700' }}>{call.other_name}</AppText>
              <AppText tone={call.status === 'missed' ? 'danger' : 'secondary'} variant="tiny" style={{ marginTop: 2 }}>
                {`${historyText(call)} · ${call.mode === 'video' ? 'Video' : 'Voice'}`}
              </AppText>
              <AppText tone="secondary" variant="tiny" style={{ marginTop: 2 }}>{new Date(call.created_at).toLocaleString()}</AppText>
            </View>
          </Pressable>
          <Pressable testID={`call-redial-${call.id}`} accessibilityLabel="Call back" disabled={!!redialing} onPress={() => void redial(call)} hitSlop={10}>
            <Ionicons name={call.mode === 'video' ? 'videocam-outline' : 'call-outline'} size={22} color={redialing === call.id ? colors.textSecondary : colors.primary} />
          </Pressable>
        </Card>
      ))}
    </Screen>
  );
}
