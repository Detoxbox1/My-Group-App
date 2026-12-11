/** Group invite management (mockup G1): reusable link, expiry, link access and friends. */
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Share, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { myFriendCards, type UserCard } from '@/lib/friends';
import { createInviteLink, getInviteLink, inviteUrl, sendDirectInvite, setInviteLinkOptions, type InviteLinkRow } from '@/lib/groups';
import { initialsOf, colorForId } from '@/lib/profiles';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

const EXPIRIES = [
  { label: 'Never', days: null },
  { label: '24 h', days: 1 },
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
];

export default function GroupInviteScreen() {
  const { colors } = useTheme();
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const [link, setLink] = useState<InviteLinkRow | null>(null);
  const [friends, setFriends] = useState<UserCard[]>([]);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [anyone, setAnyone] = useState(true);
  const [expiry, setExpiry] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    try {
      const [l, f] = await Promise.all([getInviteLink(id), myFriendCards()]);
      setNow(Date.now());
      setLink(l);
      setFriends(f);
      if (l) {
        setAnyone(l.anyone_can_join);
        setExpiry(l.expires_at ? Math.max(1, Math.round((new Date(l.expires_at).getTime() - Date.now()) / 86400000)) : null);
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not load invites.');
    }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function ensureLink(regenerate = false) {
    setBusy(true);
    setNote('');
    try {
      const code = await createInviteLink(id);
      const days = expiry;
      const until = days === null ? null : new Date(Date.now() + days * 86400000).toISOString();
      await setInviteLinkOptions(id, anyone, until);
      setLink({ code, anyone_can_join: anyone, expires_at: until, revoked: false });
      if (regenerate) setNote('New link created — the old one no longer works.');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not create invite link.');
    } finally { setBusy(false); }
  }

  async function saveOptions(nextAnyone = anyone, nextExpiry = expiry) {
    setAnyone(nextAnyone);
    setExpiry(nextExpiry);
    if (!link) return;
    const until = nextExpiry === null ? null : new Date(Date.now() + nextExpiry * 86400000).toISOString();
    try {
      await setInviteLinkOptions(id, nextAnyone, until);
      setLink({ ...link, anyone_can_join: nextAnyone, expires_at: until });
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not update link options.');
    }
  }

  async function copyLink() {
    if (!link) return;
    const url = inviteUrl(link.code);
    await Clipboard.setStringAsync(url);
    setNote('Invite link copied.');
  }

  async function shareLink() {
    if (!link) return;
    try { await Share.share({ message: `Join ${title || 'our group'}: ${inviteUrl(link.code)}` }); }
    catch { setNote('Sharing is not available here.'); }
  }

  async function inviteFriend(friend: UserCard) {
    try {
      await sendDirectInvite(id, friend.id);
      setSent((prev) => new Set(prev).add(friend.id));
    } catch (e) { setNote(e instanceof Error ? e.message : 'Could not send invite.'); }
  }

  const linkActive = !!link && !link.revoked && (!link.expires_at || new Date(link.expires_at).getTime() > now);

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.md }}>
        <IconButton icon="arrow-back" testID="screen-back" onPress={() => router.back()} />
        <AppText variant="title">Invite to {title || 'group'}</AppText>
      </View>

      {linkActive ? (
        <Card style={{ alignItems: 'center', marginBottom: spacing.md }}>
          <AppText testID="invite-link" style={{ color: colors.primary, fontWeight: '700', letterSpacing: 0.5 }}>
            {inviteUrl(link.code)}
          </AppText>
        </Card>
      ) : (
        <View>
          {link ? <AppText tone="secondary" center style={{ marginBottom: spacing.sm }}>This invite link has expired or was revoked.</AppText> : null}
          <Button label={busy ? 'Creating…' : 'Create invite link'} disabled={busy} onPress={() => ensureLink()} testID="invite-create" />
        </View>
      )}

      {linkActive ? (
        <>
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md }}>
            <View style={{ flex: 1 }}><Button label="Copy link" onPress={copyLink} testID="invite-copy" /></View>
            <View style={{ flex: 1 }}><Button label="Share" variant="secondary" onPress={shareLink} /></View>
          </View>
          <Card style={{ marginBottom: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1, paddingRight: spacing.md }}>
                <AppText style={{ fontWeight: '700' }}>Anyone with the link can join</AppText>
                <AppText tone="secondary" variant="tiny">Turn off to approve each request</AppText>
              </View>
              <Button label={anyone ? 'On' : 'Off'} small variant={anyone ? 'primary' : 'secondary'} onPress={() => saveOptions(!anyone, expiry)} testID="invite-anyone-toggle" />
            </View>
          </Card>
          <Card style={{ marginBottom: spacing.md }}>
            <AppText style={{ fontWeight: '700', marginBottom: spacing.sm }}>Link expires</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {EXPIRIES.map((e) => {
                const selected = e.days === null ? expiry === null : expiry === e.days;
                return <Button key={e.label} label={e.label} small variant={selected ? 'primary' : 'secondary'} onPress={() => saveOptions(anyone, e.days)} />;
              })}
            </View>
          </Card>
          <Button label="Regenerate link" variant="ghost" disabled={busy} onPress={() => ensureLink(true)} testID="invite-regenerate" />
        </>
      ) : null}

      {note ? <AppText tone="secondary" center style={{ marginVertical: spacing.sm }}>{note}</AppText> : null}

      <AppText variant="caption" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>Invite friends directly</AppText>
      {friends.length === 0 ? <AppText tone="secondary">No friends to invite yet.</AppText> : friends.map((f) => (
        <Card key={f.id} testID={`direct-invite-${f.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm }}>
          <Avatar initials={initialsOf(f.full_name ?? 'U')} color={colorForId(f.id)} uri={f.avatar_url} size={38} />
          <AppText style={{ flex: 1 }}>{f.full_name ?? 'Friend'}</AppText>
          <Button label={sent.has(f.id) ? 'Invited' : 'Invite'} small disabled={sent.has(f.id)} onPress={() => inviteFriend(f)} />
        </Card>
      ))}
    </Screen>
  );
}
