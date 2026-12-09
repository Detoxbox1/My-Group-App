import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function SignIn() {
  const { colors } = useTheme();
  const { signIn, demo } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSignIn() {
    setError('');
    setBusy(true);
    try {
      if (!demo && (!email.trim() || !password)) {
        setError('Please enter your email and password.');
        return;
      }
      await signIn(email.trim(), password);
      router.replace('/(main)/home');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Login failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
      </View>

      <AppText variant="title" style={{ marginTop: spacing.xxl }}>
        Welcome back 👋
      </AppText>
      <AppText variant="body" tone="secondary" style={{ marginTop: spacing.sm, marginBottom: spacing.xxl }}>
        {demo ? 'Demo mode — tap Log In to explore' : 'Log in to continue to My Group'}
      </AppText>

      <Input
        label="Email Address"
        icon="mail"
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        value={email}
        onChangeText={setEmail}
      />
      <Input label="Password" icon="lock-closed" placeholder="Your password" password value={password} onChangeText={setPassword} />

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xl }}>
        <Pressable style={{ flexDirection: 'row', alignItems: 'center' }} onPress={() => setRemember((r) => !r)}>
          <Ionicons
            name={remember ? 'checkbox' : 'square-outline'}
            size={20}
            color={remember ? colors.primary : colors.textSecondary}
            style={{ marginRight: spacing.sm }}
          />
          <AppText variant="caption">Remember Me</AppText>
        </Pressable>
        <Pressable onPress={() => router.push('/(auth)/forgot-password')} hitSlop={8}>
          <AppText variant="caption" tone="primary">
            Forgot Password?
          </AppText>
        </Pressable>
      </View>

      {error ? (
        <AppText variant="caption" tone="danger" style={{ marginBottom: spacing.md }}>
          {error}
        </AppText>
      ) : null}

      <Button label={busy ? 'Please wait…' : 'Log In'} icon="log-in" disabled={busy} onPress={handleSignIn} />

      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xxl }}>
        <AppText variant="caption" tone="secondary">
          New to My Group?{' '}
        </AppText>
        <Pressable onPress={() => router.replace('/(auth)/sign-up')} hitSlop={8}>
          <AppText variant="caption" tone="primary">
            Create Account
          </AppText>
        </Pressable>
      </View>
    </Screen>
  );
}
