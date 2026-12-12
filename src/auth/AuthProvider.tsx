import { type Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { demoMode, getSupabase } from '@/lib/supabase';

export interface CreateAccountInput {
  email: string;
  code: string;
  fullName: string;
  username: string;
  password: string;
}

interface AuthContextValue {
  session: Session | null;
  demo: boolean;
  ready: boolean;
  sendEmailOtp: (email: string, createUser: boolean) => Promise<void>;
  createAccount: (input: CreateAccountInput) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(demoMode);

  useEffect(() => {
    if (demoMode) return;
    const supabase = getSupabase();
    if (!supabase) {
      const fallback = setTimeout(() => setReady(true), 0);
      return () => clearTimeout(fallback);
    }

    let active = true;
    const readyFallback = setTimeout(() => {
      if (active) setReady(true);
    }, 8000);
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setReady(true);
    });

    void supabase.auth.getSession()
      .then(({ data }) => {
        if (active) setSession(data.session);
      })
      .catch(() => {
        if (active) setSession(null);
      })
      .finally(() => {
        clearTimeout(readyFallback);
        if (active) setReady(true);
      });

    return () => {
      active = false;
      clearTimeout(readyFallback);
      sub.subscription.unsubscribe();
    };
  }, []);

  // Maintain the profile last-active timestamp while the signed-in app is
  // foregrounded. Privacy RPCs decide whether others can see it.
  useEffect(() => {
    const userId = session?.user.id;
    if (demoMode || !userId) return;
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;
    const touchPresence = () => {
      if (!active || AppState.currentState !== 'active') return;
      void supabase.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', userId).then(() => {});
    };
    touchPresence();
    const timer = setInterval(touchPresence, 60_000);
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') touchPresence();
    });
    return () => {
      active = false;
      clearInterval(timer);
      appStateSub.remove();
    };
  }, [session?.user.id]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      demo: demoMode,
      ready,

      async sendEmailOtp(email, createUser) {
        const supabase = getSupabase();
        if (demoMode || !supabase) return;
        // createUser=true → sign-up flow (sends "Confirm signup" template code).
        // createUser=false → password reset flow (sends "Reset Password" template code).
        const { error } = createUser
          ? await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })
          : await supabase.auth.resetPasswordForEmail(email);
        if (error) throw new Error(error.message);
      },

      async createAccount({ email, code, fullName, username, password }) {
        const supabase = getSupabase();
        if (demoMode || !supabase) return;
        // 1. Verify the code (creates the auth user session). New signups receive
        //    a 'signup' code; existing accounts receive a 'magiclink' code — accept both.
        let { data: verified, error: verifyError } = await supabase.auth.verifyOtp({
          email,
          token: code,
          type: 'signup',
        });
        if (verifyError) {
          ({ data: verified, error: verifyError } = await supabase.auth.verifyOtp({
            email,
            token: code,
            type: 'magiclink',
          }));
        }
        if (verifyError) throw new Error(verifyError.message);
        const userId = verified.user?.id;
        if (!userId) throw new Error('Verification failed. Please try again.');

        // 2. Set password + auth metadata.
        const { error: pwError } = await supabase.auth.updateUser({
          password,
          data: { full_name: fullName, username },
        });
        if (pwError) throw new Error(pwError.message);

        // 3. Claim username on the profile row (trigger created it with a fallback).
        const { error: profileError } = await supabase
          .from('profiles')
          .update({ username, full_name: fullName })
          .eq('id', userId);
        if (profileError) throw new Error(profileError.message);
      },

      async signIn(email, password) {
        const supabase = getSupabase();
        if (demoMode || !supabase) return;
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
      },

      async resetPassword(email, code, newPassword) {
        const supabase = getSupabase();
        if (demoMode || !supabase) return;
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email,
          token: code,
          type: 'recovery',
        });
        if (verifyError) throw new Error(verifyError.message);
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw new Error(error.message);
      },

      async signOut() {
        const supabase = getSupabase();
        if (demoMode || !supabase) return;
        try {
          const { unregisterCurrentPushDevice } = await import('@/lib/push');
          await unregisterCurrentPushDevice();
        } catch {
          // Preserve sign-out if the device is offline; stale tokens are removed
          // by the push worker when Expo reports DeviceNotRegistered.
        }
        await supabase.auth.signOut();
      },
    }),
    [session, ready],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
