import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function ForgotPassword() {
  const { colors } = useTheme();
  const { sendEmailOtp, resetPassword, demo } = useAuth();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSendCode() {
    setError('');
    if (!email.trim()) {
      setError('Enter your email address first.');
      return;
    }
    setBusy(true);
    try {
      await sendEmailOtp(email.trim(), false);
      setCodeSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the code.');
    } finally {
      setBusy(false);
    }
  }

  async function handleChange() {
    setError('');
    if (newPassword.length < 8 || newPassword.length > 20) {
      setError('Password must be 8–20 characters.');
      return;
    }
    if (newPassword !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (!demo && (!code || !email.trim())) {
      setError('Enter the verification code from your email.');
      return;
    }
    setBusy(true);
    try {
      await resetPassword(email.trim(), code.trim(), newPassword);
      router.replace('/(auth)/sign-in');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change the password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
      </View>

      <AppText variant="title" style={{ marginTop: spacing.xl }}>
        Reset password
      </AppText>
      <AppText variant="body" tone="secondary" style={{ marginTop: spacing.sm, marginBottom: spacing.xl }}>
        We&apos;ll email you a 6-digit code to verify it&apos;s you
      </AppText>

      <Card style={{ marginBottom: spacing.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg }}>
          {['1  Email', '2  Code', '3  New password'].map((s, i) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View
                style={{
                  borderRadius: 999,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 5,
                  backgroundColor: i === 0 ? 'rgba(8,107,250,0.18)' : colors.inputBg,
                  borderWidth: 1,
                  borderColor: i === 0 ? colors.primary : colors.border,
                }}>
                <AppText variant="tiny" tone={i === 0 ? 'primary' : 'secondary'}>
                  {s}
                </AppText>
              </View>
              {i < 2 ? <View style={{ width: 12, height: 1, backgroundColor: colors.border, marginHorizontal: 4 }} /> : null}
            </View>
          ))}
        </View>

        <Input
          label="Email Address"
          icon="mail"
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Input
              label="Verification Code"
              icon="shield-checkmark"
              placeholder="Code from email"
              keyboardType="number-pad"
              maxLength={10}
              value={code}
              onChangeText={setCode}
            />
          </View>
          <View style={{ marginTop: 26 }}>
            <Button label={codeSent ? 'Resend' : 'Send Code'} small variant="secondary" disabled={busy} onPress={handleSendCode} />
          </View>
        </View>
        <Input
          label="New Password"
          icon="lock-closed"
          placeholder="New password"
          password
          value={newPassword}
          onChangeText={setNewPassword}
        />
        <Input
          label="Confirm New Password"
          icon="lock-closed"
          placeholder="Repeat new password"
          password
          value={confirm}
          onChangeText={setConfirm}
        />
      </Card>

      {error ? (
        <AppText variant="caption" tone="danger" style={{ marginBottom: spacing.md }}>
          {error}
        </AppText>
      ) : null}

      <Button label={busy ? 'Please wait…' : 'Change Password'} icon="key" disabled={busy} onPress={handleChange} />
    </Screen>
  );
}
