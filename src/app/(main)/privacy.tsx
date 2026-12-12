import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Switch, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { SectionHeader } from '@/components/ui/section-header';
import { AppText } from '@/components/ui/text';
import { getSupabase as getSupabaseRaw } from '@/lib/supabase';
import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

type Visibility = 'everyone' | 'friends' | 'nobody';
type RequestFrom = 'everyone' | 'friends_of_friends';
type MessagesFrom = 'everyone' | 'friends';

interface Settings {
  profile_visibility: Visibility;
  friend_requests_from: RequestFrom;
  messages_from: MessagesFrom;
  show_online: boolean;
  show_last_seen: boolean;
}

function Options<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { key: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.inputBg, borderRadius: radii.pill, padding: 4, gap: 4 }}>
      {options.map((o) => {
        const active = value === o.key;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: spacing.md - 2,
              borderRadius: radii.pill,
              backgroundColor: active ? colors.primary : 'transparent',
            }}>
            <AppText variant="caption" tone={active ? 'white' : 'secondary'}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Privacy() {
  const { colors } = useTheme();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const s = getSupabaseRaw();
        if (!s) throw new Error('Settings service is unavailable.');
        const { data: { user }, error: authError } = await s.auth.getUser();
        if (authError) throw authError;
        if (!user) throw new Error('Sign in to view privacy settings.');
        const { data, error: queryError } = await s.from('user_settings').select('*').eq('user_id', user.id).maybeSingle();
        if (queryError) throw queryError;
        if (!data) throw new Error('Your settings could not be found. Please sign out and back in.');
        if (active) setSettings(data as Settings);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not load privacy settings.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  async function patch(p: Partial<Settings>) {
    if (!settings) return;
    const next = { ...settings, ...p };
    setSettings(next); // optimistic
    const s = getSupabaseRaw();
    if (!s) return;
    const {
      data: { user },
    } = await s.auth.getUser();
    if (!user) return;
    const { error: err } = await s.from('user_settings').update({ ...p, updated_at: new Date().toISOString() }).eq('user_id', user.id);
    if (err) {
      setSettings(settings); // roll back
      setError(err.message);
    } else {
      setError('');
    }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
        <AppText variant="heading" style={{ marginLeft: spacing.md }}>
          Privacy Settings
        </AppText>
      </View>

      {!settings ? (
        <View style={{ marginTop: spacing.xxxl, alignItems: 'center' }}>
          {loading ? <ActivityIndicator color={colors.primary} /> : (
            <AppText variant="caption" tone="danger" testID="privacy-settings-error">
              {error || 'Could not load privacy settings.'}
            </AppText>
          )}
        </View>
      ) : (
        <>
          <SectionHeader title="Who can see my profile?" />
          <Card>
            <Options
              value={settings.profile_visibility}
              options={[
                { key: 'everyone', label: 'Everyone' },
                { key: 'friends', label: 'Friends' },
                { key: 'nobody', label: 'Nobody' },
              ]}
              onChange={(v) => patch({ profile_visibility: v })}
            />
          </Card>

          <SectionHeader title="Who can send me friend requests?" />
          <Card>
            <Options
              value={settings.friend_requests_from}
              options={[
                { key: 'everyone', label: 'Everyone' },
                { key: 'friends_of_friends', label: 'Friends of friends' },
              ]}
              onChange={(v) => patch({ friend_requests_from: v })}
            />
          </Card>

          <SectionHeader title="Who can message me?" />
          <Card>
            <Options
              value={settings.messages_from}
              options={[
                { key: 'everyone', label: 'Everyone' },
                { key: 'friends', label: 'Friends only' },
              ]}
              onChange={(v) => patch({ messages_from: v })}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, gap: spacing.sm }}>
              <Ionicons name="information-circle-outline" size={14} color={colors.textSecondary} />
              <AppText variant="tiny" tone="secondary">
                This controls who may start a new chat with you. Existing conversations stay available.
              </AppText>
            </View>
          </Card>

          <SectionHeader title="Visibility" />
          <Card padded={false}>
            <View style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.lg }}>
              <View style={{ flex: 1 }}>
                <AppText variant="body">Show online status</AppText>
                <AppText variant="tiny" tone="secondary">Hide recent presence indicators when off.</AppText>
              </View>
              <Switch
                value={settings.show_online}
                onValueChange={(v) => patch({ show_online: v })}
                trackColor={{ true: colors.primary, false: colors.border }}
                thumbColor="#FFFFFF"
              />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <AppText variant="body">Show last seen</AppText>
                <AppText variant="tiny" tone="secondary">Hide last-seen timestamps when off.</AppText>
              </View>
              <Switch
                value={settings.show_last_seen}
                onValueChange={(v) => patch({ show_last_seen: v })}
                trackColor={{ true: colors.primary, false: colors.border }}
                thumbColor="#FFFFFF"
              />
            </View>
          </Card>

          {error ? (
            <AppText variant="caption" tone="danger" style={{ marginTop: spacing.lg }}>
              {error}
            </AppText>
          ) : null}

          <AppText variant="tiny" tone="secondary" center style={{ marginTop: spacing.xxl, opacity: 0.8 }}>
            These rules are enforced by database security (RLS), not just the app.
          </AppText>
        </>
      )}
    </Screen>
  );
}
