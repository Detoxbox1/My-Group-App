import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { getSupabase } from '@/lib/supabase';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function AccountSettings() {
  const { colors } = useTheme();
  const { demo } = useAuth();
  const [email, setEmail] = useState('');
  const [nextEmail, setNextEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const s = getSupabase();
        const { data, error: authError } = await s?.auth.getUser() ?? { data: { user: null }, error: null };
        if (authError) throw authError;
        if (active) {
          setEmail(data.user?.email ?? '');
          setNextEmail(data.user?.email ?? '');
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not load account details.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  async function changeEmail() {
    setError('');
    setNotice('');
    const target = nextEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(target)) {
      setError('Enter a valid email address.');
      return;
    }
    if (target === email.toLowerCase()) {
      setError('That is already your current email address.');
      return;
    }
    if (demo) {
      setError('Email changes are disabled in demo mode.');
      return;
    }
    const s = getSupabase();
    if (!s) {
      setError('Account service is unavailable. Try again shortly.');
      return;
    }
    setSaving(true);
    try {
      const { error: updateError } = await s.auth.updateUser({ email: target });
      if (updateError) throw updateError;
      setNotice('Confirmation instructions were sent. Your sign-in email changes after you confirm.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the email change.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
        <AppText variant="heading" style={{ marginLeft: spacing.md }}>Account Settings</AppText>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} />
      ) : (
        <>
          <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
            SIGN-IN EMAIL
          </AppText>
          <Card>
            <AppText variant="bodyBold">{email || 'No email on this account'}</AppText>
            <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xs }}>
              Used to sign in and receive account verification messages.
            </AppText>
            <View style={{ marginTop: spacing.lg }}>
              <Input
                label="New email address"
                icon="mail-outline"
                value={nextEmail}
                onChangeText={setNextEmail}
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!saving && !demo}
                testID="account-new-email"
              />
              <Button
                label={saving ? 'Sending…' : 'Change email'}
                onPress={changeEmail}
                disabled={saving || demo}
                testID="account-change-email"
              />
              {demo ? <AppText variant="tiny" tone="secondary" style={{ marginTop: spacing.sm }}>Account changes are disabled in demo mode.</AppText> : null}
            </View>
          </Card>

          {error ? <AppText variant="caption" tone="danger" style={{ marginTop: spacing.md }}>{error}</AppText> : null}
          {notice ? <AppText variant="caption" tone="primary" style={{ marginTop: spacing.md }} testID="account-email-notice">{notice}</AppText> : null}

          <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xxl, marginBottom: spacing.sm }}>
            PROFILE
          </AppText>
          <Card padded={false}>
            <Pressable
              onPress={() => router.push('/(main)/edit-profile')}
              style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.lg }}
              testID="account-edit-profile">
              <View style={{ flex: 1 }}>
                <AppText variant="bodyBold">Edit profile details</AppText>
                <AppText variant="caption" tone="secondary">Name, username, bio and photos</AppText>
              </View>
              <AppText tone="secondary">›</AppText>
            </Pressable>
          </Card>
          <AppText variant="tiny" tone="secondary" style={{ marginTop: spacing.md }}>
            To permanently remove your account, use Delete account at the bottom of your Profile page.
          </AppText>
        </>
      )}
    </Screen>
  );
}
