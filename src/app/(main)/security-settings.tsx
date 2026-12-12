import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { getSupabase } from '@/lib/supabase';
import { spacing } from '@/theme';

export default function SecuritySettings() {
  const { demo } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function changePassword() {
    setError('');
    setNotice('');
    if (demo) return setError('Security changes are disabled in demo mode.');
    if (newPassword.length < 8) return setError('Use at least 8 characters for your new password.');
    if (newPassword !== confirmPassword) return setError('The new passwords do not match.');
    if (currentPassword === newPassword) return setError('Choose a password different from your current one.');
    const s = getSupabase();
    if (!s) return setError('Security service is unavailable. Try again shortly.');
    setBusy(true);
    try {
      const { data: { user }, error: userError } = await s.auth.getUser();
      if (userError) throw userError;
      if (!user?.email) throw new Error('This account has no password-based sign-in email.');
      const { error: verifyError } = await s.auth.signInWithPassword({ email: user.email, password: currentPassword });
      if (verifyError) throw new Error('Current password is incorrect.');
      const { error: changeError } = await s.auth.updateUser({ password: newPassword });
      if (changeError) throw changeError;
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password changed.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change the password.');
    } finally {
      setBusy(false);
    }
  }

  function confirmSignOutOtherSessions() {
    if (demo) {
      setError('Session controls are disabled in demo mode.');
      return;
    }
    Alert.alert('Sign out other devices?', 'This keeps you signed in here and revokes other active sessions.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out other devices', style: 'destructive', onPress: () => { void signOutOtherSessions(); } },
    ]);
  }

  async function signOutOtherSessions() {
    const s = getSupabase();
    if (!s) return setError('Security service is unavailable.');
    setSigningOut(true);
    setError('');
    setNotice('');
    try {
      const { error: signOutError } = await s.auth.signOut({ scope: 'others' });
      if (signOutError) throw signOutError;
      setNotice('Other active sessions have been signed out.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign out other devices.');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
        <AppText variant="heading" style={{ marginLeft: spacing.md }}>Security Settings</AppText>
      </View>

      <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>PASSWORD</AppText>
      <Card>
        <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.lg }}>
          Verify your current password before choosing a new one.
        </AppText>
        <Input label="Current password" icon="lock-closed-outline" password value={currentPassword} onChangeText={setCurrentPassword} autoCapitalize="none" editable={!busy && !demo} testID="security-current-password" />
        <Input label="New password" icon="key-outline" password value={newPassword} onChangeText={setNewPassword} autoCapitalize="none" editable={!busy && !demo} testID="security-new-password" />
        <Input label="Confirm new password" icon="checkmark-circle-outline" password value={confirmPassword} onChangeText={setConfirmPassword} autoCapitalize="none" editable={!busy && !demo} testID="security-confirm-password" />
        <Button label={busy ? 'Updating…' : 'Change password'} onPress={() => void changePassword()} disabled={busy || demo} testID="security-change-password" />
      </Card>

      <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xxl, marginBottom: spacing.sm }}>ACTIVE SESSIONS</AppText>
      <Card>
        <AppText variant="bodyBold">Sign out other devices</AppText>
        <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.sm, marginBottom: spacing.lg }}>
          Revoke other active sign-ins while keeping this device connected.
        </AppText>
        <Button label={signingOut ? 'Signing out…' : 'Sign out other sessions'} variant="secondary" onPress={confirmSignOutOtherSessions} disabled={signingOut || demo} testID="security-signout-others" />
      </Card>

      {demo ? <AppText variant="tiny" tone="secondary" style={{ marginTop: spacing.md }}>Security actions are unavailable in demo mode.</AppText> : null}
      {error ? <AppText variant="caption" tone="danger" style={{ marginTop: spacing.md }} testID="security-error">{error}</AppText> : null}
      {notice ? <AppText variant="caption" tone="primary" style={{ marginTop: spacing.md }} testID="security-notice">{notice}</AppText> : null}
      {busy || signingOut ? <ActivityIndicator style={{ marginTop: spacing.md }} /> : null}
    </Screen>
  );
}
