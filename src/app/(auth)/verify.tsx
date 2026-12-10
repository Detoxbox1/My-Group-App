import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { clearPendingSignup, getPendingSignup } from '@/auth/pending';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

const CODE_LENGTH = 8;

export default function Verify() {
  const { colors } = useTheme();
  const params = useLocalSearchParams();
  const email = String(params.email ?? '');
  const flow = String(params.flow ?? 'signup') === 'reset' ? 'reset' : 'signup';

  const { sendEmailOtp, createAccount, resetPassword, demo } = useAuth();

  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(42);
  const refs = useRef<Array<{ focus: () => void } | null>>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const code = digits.join('');

  function setDigit(i: number, raw: string) {
    const clean = raw.replace(/[^0-9]/g, '');
    if (clean.length > 1) {
      const next = Array(CODE_LENGTH).fill('');
      clean.slice(0, CODE_LENGTH).split('').forEach((c, idx) => {
        next[idx] = c;
      });
      setDigits(next);
      refs.current[Math.min(clean.length, CODE_LENGTH - 1)]?.focus();
      return;
    }
    const next = [...digits];
    next[i] = clean;
    setDigits(next);
    if (clean && i < CODE_LENGTH - 1) refs.current[i + 1]?.focus();
  }

  function handleKeyPress(i: number, key: string) {
    if (key === 'Backspace' && !digits[i] && i > 0) {
      refs.current[i - 1]?.focus();
    }
  }

  async function handleResend() {
    if (cooldown > 0 || busy) return;
    setError('');
    setBusy(true);
    try {
      await sendEmailOtp(email, flow === 'signup');
      setCooldown(42);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resend the code.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify() {
    setError('');
    if (!demo && code.length < CODE_LENGTH) {
      setError(`Enter the full ${CODE_LENGTH}-digit code from your email.`);
      return;
    }
    setBusy(true);
    try {
      if (flow === 'signup') {
        const p = getPendingSignup();
        if (!demo && (!p || p.email !== email)) {
          setError('Session expired — please fill the sign-up form again.');
          setBusy(false);
          return;
        }
        await createAccount({
          email,
          code: code.trim(),
          fullName: p?.fullName ?? 'My Group User',
          username: p?.username ?? `user_${Math.random().toString(36).slice(2, 8)}`,
          password: p?.password ?? '',
        });
        clearPendingSignup();
        router.replace('/(main)/home');
      } else {
        if (newPassword.length < 8 || newPassword.length > 20) {
          setError('Password must be 8–20 characters.');
          setBusy(false);
          return;
        }
        if (newPassword !== confirm) {
          setError('Passwords do not match.');
          setBusy(false);
          return;
        }
        await resetPassword(email, code.trim(), newPassword);
        router.replace('/(auth)/sign-in');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: colors.inputBg,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
        </Pressable>
      </View>

      {/* Brand */}
      <View style={{ alignItems: 'center', marginTop: spacing.xxl }}>
        <LinearGradient
          colors={[...gradient.brand]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ width: 64, height: 64, borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center' }}>
          <AppText variant="heading" tone="white">
            MG
          </AppText>
        </LinearGradient>
        <AppText variant="title" style={{ marginTop: spacing.lg }}>
          Verify your email
        </AppText>
        <AppText variant="body" tone="secondary" style={{ marginTop: spacing.sm }}>
          We sent an {CODE_LENGTH}-digit code to
        </AppText>

        {/* Email pill + change */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            backgroundColor: colors.inputBg,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radii.pill,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.sm + 2,
            marginTop: spacing.md,
          }}>
          <Ionicons name="mail-outline" size={15} color={colors.textSecondary} />
          <AppText variant="caption">{email || 'your email'}</AppText>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <AppText variant="caption" tone="primary">
              Change
            </AppText>
          </Pressable>
        </View>
      </View>

      {/* Digit boxes */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.xxl }}>
        {digits.map((d, i) => (
          <TextInput
            key={i}
            ref={(r) => {
              refs.current[i] = r;
            }}
            value={d}
            onChangeText={(v) => setDigit(i, v)}
            onKeyPress={({ nativeEvent }) => handleKeyPress(i, nativeEvent.key)}
            keyboardType="number-pad"
            maxLength={CODE_LENGTH}
            selectTextOnFocus
            style={{
              width: 38,
              height: 50,
              borderRadius: radii.md,
              borderWidth: 1.5,
              borderColor: d ? colors.primary : colors.border,
              backgroundColor: colors.inputBg,
              color: colors.text,
              fontSize: 20,
              fontWeight: '700',
              textAlign: 'center',
            }}
          />
        ))}
      </View>

      {/* Resend */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xl, gap: 6 }}>
        <AppText variant="caption" tone="secondary">
          Didn&apos;t get the code?
        </AppText>
        <Pressable onPress={handleResend} hitSlop={8}>
          <AppText variant="caption" tone={cooldown > 0 ? 'secondary' : 'primary'}>
            {cooldown > 0 ? `Resend in 0:${String(cooldown).padStart(2, '0')}` : 'Resend'}
          </AppText>
        </Pressable>
      </View>

      {/* Reset-flow: new password step */}
      {flow === 'reset' ? (
        <View style={{ marginTop: spacing.xxl }}>
          <Input label="New Password" icon="lock-closed" placeholder="New password" password value={newPassword} onChangeText={setNewPassword} />
          <Input label="Confirm New Password" icon="lock-closed" placeholder="Repeat new password" password value={confirm} onChangeText={setConfirm} />
        </View>
      ) : null}

      {error ? (
        <AppText variant="caption" tone="danger" center style={{ marginTop: spacing.lg }}>
          {error}
        </AppText>
      ) : null}

      {/* CTA */}
      <Pressable onPress={handleVerify} disabled={busy} style={{ marginTop: spacing.xxl, borderRadius: radii.pill, overflow: 'hidden', opacity: busy ? 0.7 : 1 }}>
        <LinearGradient
          colors={[...gradient.brand]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ paddingVertical: spacing.lg, alignItems: 'center', borderRadius: radii.pill }}>
          <AppText variant="bodyBold" tone="white">
            {busy ? 'Please wait…' : flow === 'signup' ? 'Verify & Continue' : 'Set New Password'}
          </AppText>
        </LinearGradient>
      </Pressable>

      <AppText variant="tiny" tone="secondary" center style={{ marginTop: spacing.xl, opacity: 0.8 }}>
        By continuing you agree to our Terms & Privacy Policy.
      </AppText>
    </Screen>
  );
}
