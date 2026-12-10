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
  const { sendEmailOtp, demo } = useAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSendCode() {
    setError('');
    if (!demo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address first.');
      return;
    }
    setBusy(true);
    try {
      await sendEmailOtp(email.trim(), false);
      router.push({ pathname: '/(auth)/verify', params: { email: email.trim(), flow: 'reset' } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the code.');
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
        We&apos;ll email you an 8-digit code to verify it&apos;s you
      </AppText>

      <Card style={{ marginBottom: spacing.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg }}>
          {['1  Email', '2  Verify', '3  New password'].map((s, i) => (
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
      </Card>

      {error ? (
        <AppText variant="caption" tone="danger" style={{ marginBottom: spacing.md }}>
          {error}
        </AppText>
      ) : null}

      <Button label={busy ? 'Sending code…' : 'Send Verification Code'} icon="shield-checkmark" disabled={busy} onPress={handleSendCode} />
    </Screen>
  );
}
