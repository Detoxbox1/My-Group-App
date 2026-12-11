/** Explicit ownership transfer (mockup H1) — current owner selects any other member. */
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { listGroupMembers, sendMessage, type GroupMember } from '@/lib/chat';
import { transferOwnership } from '@/lib/groups';
import { colorForId, initialsOf } from '@/lib/profiles';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function TransferOwnershipScreen() {
  const { colors } = useTheme();
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [selected, setSelected] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try { setMembers(await listGroupMembers(id)); }
    catch (e) { setNote(e instanceof Error ? e.message : 'Could not load members.'); }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function transfer() {
    if (!selected || busy) return;
    const newOwner = members.find((m) => m.user_id === selected);
    if (!newOwner) return;
    setBusy(true);
    setNote('');
    try {
      await transferOwnership(id, selected);
      // Best-effort announcement; the ownership change itself is authoritative.
      await sendMessage(id, `Group ownership was transferred to ${newOwner.full_name ?? 'a member'}.`).catch(() => {});
      setNote('Ownership transferred. You are now an admin.');
      setTimeout(() => router.back(), 900);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not transfer ownership.');
    } finally { setBusy(false); }
  }

  const candidates = members.filter((m) => m.role !== 'owner');

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.md }}>
        <IconButton icon="arrow-back" testID="screen-back" onPress={() => router.back()} />
        <AppText variant="title">Transfer ownership</AppText>
      </View>
      <Card style={{ borderColor: colors.warning, marginBottom: spacing.lg }}>
        <AppText>
          The new owner gets full control of <AppText style={{ fontWeight: '700' }}>{title || 'this group'}</AppText> — including deleting the group. You&apos;ll become an admin.
        </AppText>
      </Card>
      <AppText variant="caption" style={{ marginBottom: spacing.sm }}>Choose the new owner</AppText>
      {candidates.map((m) => {
        const active = selected === m.user_id;
        return (
          <Pressable key={m.user_id} testID={`transfer-member-${m.user_id}`} onPress={() => { setSelected(m.user_id); setConfirm(false); }}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm, borderWidth: active ? 1 : 0, borderColor: active ? colors.primary : colors.border }}>
            <Avatar initials={initialsOf(m.full_name ?? 'U')} color={colorForId(m.user_id)} uri={m.avatar_url} size={40} />
            <View style={{ flex: 1 }}>
              <AppText style={{ fontWeight: '700' }}>{m.full_name ?? 'Member'}</AppText>
              <AppText tone="secondary" variant="tiny">{m.role === 'admin' ? 'Admin' : 'Member'}</AppText>
            </View>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: active ? colors.primary : colors.border, backgroundColor: active ? colors.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {active ? <AppText variant="tiny" tone="white">✓</AppText> : null}
            </View>
          </Card>
        </Pressable>
        );
      })}
      {candidates.length === 0 ? <AppText tone="secondary">Add another member before transferring ownership.</AppText> : null}
      {confirm ? (
        <Card style={{ marginTop: spacing.md, borderColor: colors.warning }}>
          <AppText style={{ fontWeight: '700' }}>Transfer ownership?</AppText>
          <AppText tone="secondary" style={{ marginTop: spacing.xs }}>This is immediate. You&apos;ll become an admin; this cannot be undone by you.</AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
            <View style={{ flex: 1 }}><Button label={busy ? 'Transferring…' : 'Confirm transfer'} disabled={busy} onPress={transfer} testID="transfer-confirm" /></View>
            <View style={{ flex: 1 }}><Button label="Cancel" variant="secondary" disabled={busy} onPress={() => setConfirm(false)} /></View>
          </View>
        </Card>
      ) : (
        <Button label="Transfer ownership" disabled={!selected} style={{ marginTop: spacing.md }} onPress={() => setConfirm(true)} testID="transfer-open-confirm" />
      )}
      {note ? <AppText tone="secondary" center style={{ marginTop: spacing.md }}>{note}</AppText> : null}
    </Screen>
  );
}
