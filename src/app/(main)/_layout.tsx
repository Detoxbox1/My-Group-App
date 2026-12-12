import { Stack, router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { type CallSession, listRingingCallsForMe, subscribeIncomingCalls } from '@/lib/calls';

export default function MainLayout() {
  const { session, ready } = useAuth();
  const pathname = usePathname();
  const activeCall = useRef('');

  useEffect(() => {
    if (!pathname.includes('/call/')) activeCall.current = '';
  }, [pathname]);

  useEffect(() => {
    if (!ready || !session?.user.id) return;
    let live = true;
    const route = (call: CallSession) => {
      if (!live || call.status !== 'ringing' || call.callee_id !== session.user.id) return;
      if (activeCall.current === call.id) return;
      activeCall.current = call.id;
      router.push({ pathname: '/(main)/call/[id]', params: { id: call.id } });
    };
    const unsubscribe = subscribeIncomingCalls(session.user.id, route);
    const timer = setTimeout(() => {
      void listRingingCallsForMe().then((calls) => calls.forEach(route)).catch(() => {});
    }, 0);
    return () => {
      live = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [ready, session?.user.id]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="chat/[id]" />
      <Stack.Screen name="call/[id]" />
      <Stack.Screen name="chat-info" />
      <Stack.Screen name="group-settings" />
      <Stack.Screen name="group-invite" />
      <Stack.Screen name="group-requests" />
      <Stack.Screen name="group-transfer" />
      <Stack.Screen name="group/[id]" />
      <Stack.Screen name="j/[code]" />
      <Stack.Screen name="new-chat" />
      <Stack.Screen name="edit-profile" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="user/[id]" />
    </Stack>
  );
}
