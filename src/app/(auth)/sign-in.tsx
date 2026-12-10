import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppText } from '@/components/ui/text';
import { palette, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Round glass button that always reads on the dark blend zone. */
function TopRoundButton({ icon, onPress }: { icon: keyof typeof Ionicons.glyphMap; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={{
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.22)',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name={icon} size={20} color={palette.white} />
    </Pressable>
  );
}

export default function SignIn() {
  const { colors, isDark, setMode } = useTheme();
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
      if (!demo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('That’s not an email address — log in with your email (like name@example.com). Usernames can’t be used to log in yet.');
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
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Blended background: deep navy top melting into the theme background */}
      <LinearGradient
        colors={[palette.navy, colors.background]}
        locations={[0, 0.42]}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg }}>
            <TopRoundButton icon="arrow-back" onPress={() => router.back()} />
            <TopRoundButton icon={isDark ? 'sunny' : 'moon'} onPress={() => setMode(isDark ? 'light' : 'dark')} />
          </View>

          <AppText variant="title" style={{ marginTop: spacing.xxl, color: palette.white }}>
            Welcome back 👋
          </AppText>
          <AppText variant="body" style={{ marginTop: spacing.sm, marginBottom: spacing.xxl, color: 'rgba(255,255,255,0.75)' }}>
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
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
