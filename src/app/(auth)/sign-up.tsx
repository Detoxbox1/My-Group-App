import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { setPendingSignup } from '@/auth/pending';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

const steps = ['Email', 'Verify', 'Profile'];

export default function SignUp() {
  const { colors } = useTheme();
  const { sendEmailOtp, demo } = useAuth();

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const rules = [
    { label: '8–20 characters', ok: password.length >= 8 && password.length <= 20 },
    { label: 'Letters, numbers or symbols — any mix', ok: password.length > 0 },
    { label: 'No symbol is required', ok: password.length > 0 },
    { label: 'Passwords match', ok: password.length > 0 && password === confirm },
  ];

  async function handleContinue() {
    setError('');
    if (!demo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address first.');
      return;
    }
    if (!demo && (!fullName.trim() || !username.trim())) {
      setError('Fill in your name and a username.');
      return;
    }
    if (password.length < 8 || password.length > 20) {
      setError('Password must be 8–20 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await sendEmailOtp(email.trim(), true);
      setPendingSignup({
        email: email.trim(),
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        password,
      });
      router.push({ pathname: '/(auth)/verify', params: { email: email.trim(), flow: 'signup' } });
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
        Create your account
      </AppText>
      <AppText variant="body" tone="secondary" style={{ marginTop: spacing.sm }}>
        {demo ? 'Demo mode — form is interactive, nothing is sent' : 'Join My Group — one app, many connections'}
      </AppText>

      {/* Step chips */}
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xl, marginBottom: spacing.xl }}>
        {steps.map((s, i) => (
          <View
            key={s}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              borderRadius: 999,
              paddingHorizontal: spacing.md,
              paddingVertical: 6,
              backgroundColor: i === 0 ? 'rgba(8,107,250,0.18)' : colors.inputBg,
              borderWidth: 1,
              borderColor: i === 0 ? colors.primary : colors.border,
            }}>
            <AppText variant="tiny" tone={i === 0 ? 'primary' : 'secondary'}>
              {i + 1}. {s}
            </AppText>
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
      <Input label="Full Name" icon="person" placeholder="Your full name" value={fullName} onChangeText={setFullName} />
      <Input
        label="Username"
        icon="at"
        placeholder="unique_username"
        autoCapitalize="none"
        value={username}
        onChangeText={setUsername}
      />
      <Input label="Password" icon="lock-closed" placeholder="Create a password" password value={password} onChangeText={setPassword} />
      <Input label="Confirm Password" icon="lock-closed" placeholder="Repeat your password" password value={confirm} onChangeText={setConfirm} />

      {/* Password rules */}
      <View style={{ marginBottom: spacing.xl, gap: spacing.sm }}>
        {rules.map((r) => (
          <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons
              name={r.ok ? 'checkmark-circle' : 'ellipse-outline'}
              size={16}
              color={r.ok ? colors.success : colors.textSecondary}
              style={{ marginRight: spacing.sm }}
            />
            <AppText variant="caption" tone={r.ok ? 'success' : 'secondary'}>
              {r.label}
            </AppText>
          </View>
        ))}
      </View>

      <Pressable style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xl }} onPress={() => setAgreed((a) => !a)}>
        <Ionicons
          name={agreed ? 'checkbox' : 'square-outline'}
          size={20}
          color={agreed ? colors.primary : colors.textSecondary}
          style={{ marginRight: spacing.sm }}
        />
        <AppText variant="caption" style={{ flex: 1 }}>
          I agree to the{' '}
          <AppText variant="caption" tone="primary" onPress={() => router.push('/legal/terms')} suppressHighlighting>
            Terms of Service
          </AppText>{' '}
          and{' '}
          <AppText variant="caption" tone="primary" onPress={() => router.push('/legal/privacy')} suppressHighlighting>
            Privacy Policy
          </AppText>
          . I confirm I am 13+.
        </AppText>
      </Pressable>

      {error ? (
        <AppText variant="caption" tone="danger" style={{ marginBottom: spacing.md }}>
          {error}
        </AppText>
      ) : null}

      <Button
        label={busy ? 'Sending code…' : 'Continue to Verify'}
        icon="mail-unread"
        disabled={!agreed || busy}
        onPress={handleContinue}
      />
    </Screen>
  );
}
