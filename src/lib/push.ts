import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { getSupabase } from '@/lib/supabase';

const LOCAL_TOKEN_KEY = 'my-group.native-push-token';
const LEGACY_EXPO_TOKEN_KEY = 'my-group.expo-push-token';

export async function hasRegisteredPushDevice(): Promise<boolean> {
  return Boolean(await AsyncStorage.getItem(LOCAL_TOKEN_KEY));
}

/** Ask permission and register this installation's native FCM/APNs token in Supabase. */
export async function registerPushDevice(): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    throw new Error('Push notifications require the iOS or Android app.');
  }
  if (!Device.isDevice) throw new Error('Push notifications require a physical device, not a simulator.');

  const supabase = getSupabase();
  if (!supabase) throw new Error('Push registration needs a signed-in account.');
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw new Error(userError.message);
  if (!user) throw new Error('Sign in before enabling push notifications.');

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'General',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#086BFA',
    });
  }

  let permissions = await Notifications.getPermissionsAsync();
  if (permissions.status !== 'granted') permissions = await Notifications.requestPermissionsAsync();
  if (permissions.status !== 'granted') throw new Error('Notification permission was not granted on this device.');

  let deviceToken: Awaited<ReturnType<typeof Notifications.getDevicePushTokenAsync>>;
  try {
    deviceToken = await Notifications.getDevicePushTokenAsync();
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : '';
    const setup = Platform.OS === 'android'
      ? ' Verify that Firebase google-services.json is configured in this native build.'
      : ' Verify that APNs push capability and signing are configured for this native build.';
    throw new Error(`Could not obtain a native push token.${setup}${detail}`);
  }
  const token = deviceToken.data;
  const provider = deviceToken.type === 'android' ? 'fcm' : deviceToken.type === 'ios' ? 'apns' : null;
  if (!token || !provider) throw new Error('Could not obtain a native push token for this device.');

  // Remove a previous Expo gateway token left by an older app build on this installation.
  const legacyExpoToken = await AsyncStorage.getItem(LEGACY_EXPO_TOKEN_KEY);
  if (legacyExpoToken) {
    const { error: legacyDeleteError } = await supabase.from('devices')
      .delete().eq('expo_push_token', legacyExpoToken).eq('user_id', user.id);
    if (legacyDeleteError) throw new Error(legacyDeleteError.message);
    await AsyncStorage.removeItem(LEGACY_EXPO_TOKEN_KEY);
  }

  const { data: existing, error: lookupError } = await supabase.from('devices')
    .select('id')
    .eq('native_push_token', token)
    .maybeSingle();
  if (lookupError) throw new Error(lookupError.message);

  const deviceInfo = {
    user_id: user.id,
    expo_push_token: null,
    native_push_token: token,
    native_push_provider: provider,
    device_name: Device.deviceName ?? Device.modelName ?? 'My Group device',
    platform: Platform.OS,
    last_active_at: new Date().toISOString(),
  };
  const result = existing
    ? await supabase.from('devices').update(deviceInfo).eq('id', existing.id)
    : await supabase.from('devices').insert(deviceInfo);
  if (result.error) {
    if (result.error.code === '23505') throw new Error('This device is still registered to another account. Sign out there, then try again.');
    throw new Error(result.error.message);
  }
  await AsyncStorage.setItem(LOCAL_TOKEN_KEY, token);
}

/** Remove only this app installation's current and legacy push tokens before sign-out. */
export async function unregisterCurrentPushDevice(): Promise<void> {
  const token = await AsyncStorage.getItem(LOCAL_TOKEN_KEY);
  const legacyExpoToken = await AsyncStorage.getItem(LEGACY_EXPO_TOKEN_KEY);
  const supabase = getSupabase();
  if (supabase && token) {
    const { error } = await supabase.from('devices').delete().eq('native_push_token', token);
    if (error) throw new Error(error.message);
  }
  if (supabase && legacyExpoToken) {
    const { error } = await supabase.from('devices').delete().eq('expo_push_token', legacyExpoToken);
    if (error) throw new Error(error.message);
  }
  await AsyncStorage.multiRemove([LOCAL_TOKEN_KEY, LEGACY_EXPO_TOKEN_KEY]);
}
