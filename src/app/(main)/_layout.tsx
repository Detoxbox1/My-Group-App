import { Stack } from 'expo-router';

/**
 * Main navigator: a STACK wrapping the tab group.
 * Detail screens (chat, new-chat, profile pages) are stack siblings of the
 * tabs — the canonical expo-router layout, so pushes always navigate.
 */
export default function MainLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="chat/[id]" />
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
      <Stack.Screen name="user/[id]" />
    </Stack>
  );
}
