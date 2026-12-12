import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Switch, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { getSupabase } from '@/lib/supabase';
import { hasRegisteredPushDevice, registerPushDevice, unregisterCurrentPushDevice } from '@/lib/push';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

type Preferences = { notify_friends: boolean; notify_posts: boolean; notify_messages: boolean; notify_groups: boolean };

export default function NotificationSettings() {
  const { colors } = useTheme();
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const s = getSupabase();
        if (!s) throw new Error('Settings service is unavailable.');
        const { data: { user }, error: authError } = await s.auth.getUser();
        if (authError) throw authError;
        if (!user) throw new Error('Sign in to manage notification settings.');
        const { data, error: queryError } = await s.from('user_settings')
          .select('notify_friends, notify_posts, notify_messages, notify_groups')
          .eq('user_id', user.id)
          .maybeSingle();
        if (queryError) throw queryError;
        if (!data) throw new Error('Your settings could not be found.');
        if (active) setPreferences({
          notify_friends: data.notify_friends,
          notify_posts: data.notify_posts,
          notify_messages: data.notify_messages,
          notify_groups: data.notify_groups,
        });
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not load preferences.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    void hasRegisteredPushDevice().then((registered) => { if (active) setPushEnabled(registered); }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function toggle(key: keyof Preferences, value: boolean) {
    if (!preferences || saving) return;
    const previous = preferences;
    setPreferences({ ...previous, [key]: value });
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const s = getSupabase();
      if (!s) throw new Error('Settings service is unavailable.');
      const { data: { user }, error: authError } = await s.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error('Sign in to update notification settings.');
      const { error: updateError } = await s.from('user_settings')
        .update({ [key]: value, updated_at: new Date().toISOString() })
        .eq('user_id', user.id);
      if (updateError) throw updateError;
      setSaved(true);
    } catch (e) {
      setPreferences(previous);
      setError(e instanceof Error ? e.message : 'Could not save this preference.');
    } finally {
      setSaving(false);
    }
  }

  async function togglePush() {
    setPushBusy(true);
    setPushError('');
    try {
      if (pushEnabled) {
        await unregisterCurrentPushDevice();
        setPushEnabled(false);
      } else {
        await registerPushDevice();
        setPushEnabled(true);
      }
    } catch (e) {
      setPushError(e instanceof Error ? e.message : 'Could not update push registration.');
    } finally {
      setPushBusy(false);
    }
  }

  const row = (key: keyof Preferences, title: string, description: string, testID: string) => (
    <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg }}>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyBold">{title}</AppText>
        <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xs }}>{description}</AppText>
      </View>
      <Switch
        value={preferences?.[key] ?? false}
        onValueChange={(value) => void toggle(key, value)}
        disabled={saving || !preferences}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor="#FFFFFF"
        testID={testID}
      />
    </View>
  );

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
        <AppText variant="heading" style={{ marginLeft: spacing.md }}>Notification Settings</AppText>
      </View>

      <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
        NOTIFICATION CATEGORIES
      </AppText>
      {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} /> : (
        <Card padded={false}>
          {row('notify_friends', 'New followers & friend requests', 'Show social updates in Activity and Notifications.', 'notify-new-followers')}
          <View style={{ height: 1, backgroundColor: colors.border, marginLeft: spacing.lg }} />
          {row('notify_posts', 'Post reactions, comments & polls', 'Show post activity in Activity and Notifications.', 'notify-post-activity')}
          <View style={{ height: 1, backgroundColor: colors.border, marginLeft: spacing.lg }} />
          {row('notify_messages', 'Direct messages', 'Notify for new private-chat messages.', 'notify-message-activity')}
          <View style={{ height: 1, backgroundColor: colors.border, marginLeft: spacing.lg }} />
          {row('notify_groups', 'Group activity', 'Notify for group messages, invites and join requests.', 'notify-group-activity')}
        </Card>
      )}
      {saved ? <AppText variant="tiny" tone="primary" style={{ marginTop: spacing.sm }}>Preferences saved.</AppText> : null}
      {error ? <AppText variant="caption" tone="danger" style={{ marginTop: spacing.md }}>{error}</AppText> : null}

      <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xxl, marginBottom: spacing.sm }}>
        DEVICE ALERTS
      </AppText>
      <Card>
        <AppText variant="bodyBold">Push notifications</AppText>
        <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.sm, marginBottom: spacing.lg }}>
          {Platform.OS === 'web'
            ? 'Push delivery is available in the iOS and Android app builds. This browser still receives live in-app updates.'
            : 'Enable alerts on this device. You can turn them off here or in your device settings.'}
        </AppText>
        {Platform.OS === 'web' ? null : (
          <Button
            label={pushBusy ? 'Updating…' : pushEnabled ? 'Turn off on this device' : 'Enable on this device'}
            variant={pushEnabled ? 'secondary' : 'primary'}
            onPress={() => void togglePush()}
            disabled={pushBusy}
            testID="push-registration-toggle"
          />
        )}
        {pushError ? <AppText variant="caption" tone="danger" style={{ marginTop: spacing.md }} testID="push-registration-error">{pushError}</AppText> : null}
        {pushEnabled ? <AppText variant="tiny" tone="primary" style={{ marginTop: spacing.sm }}>Push is enabled for this device.</AppText> : null}
      </Card>
    </Screen>
  );
}
