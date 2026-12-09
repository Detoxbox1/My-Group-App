import { Redirect } from 'expo-router';

import { useAuth } from '@/auth/AuthProvider';

export default function Index() {
  const { session, ready, demo } = useAuth();
  if (!ready) return null;
  return <Redirect href={session && !demo ? '/(main)/home' : '/(auth)/welcome'} />;
}
