/**
 * Compose post (mockup B2) + poll composer (mockup C1).
 * Text + photo + "Add poll" toggle, audience chips (Friends / Friends &
 * followers), Post button top + bottom. Default poll expiry 24 h.
 */
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { router } from 'expo-router';

import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { useAuth } from '@/auth/AuthProvider';
import {
  avatarColor,
  createPoll,
  createPost,
  initialsOf,
  type Audience,
} from '@/lib/feed';
import { pickImage, uploadPostImage, type PickedImage } from '@/lib/media';
import { getSupabase } from '@/lib/supabase';

const DURATIONS = [
  { label: '8 hours', hours: 8 },
  { label: '24 hours', hours: 24 },
  { label: '3 days', hours: 72 },
  { label: '7 days', hours: 168 },
];

export default function Compose() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const user = session?.user;
  const [text, setText] = useState('');
  const [audience, setAudience] = useState<Audience>('friends');
  const [photo, setPhoto] = useState<PickedImage | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [showPoll, setShowPoll] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [multiple, setMultiple] = useState(false);
  const [duration, setDuration] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<{ full_name: string; username: string; avatar_url: string | null } | null>(null);

  useEffect(() => {
    (async () => {
      const s = getSupabase();
      if (!s || !user) return;
      const { data } = await s.from('profiles').select('full_name, username, avatar_url').eq('id', user.id).maybeSingle();
      if (data) setMe(data);
    })();
  }, [user]);

  const pick = async () => {
    try {
      const img = await pickImage('library');
      if (!img) return;
      setPhoto(img);
      if (user) {
        const url = await uploadPostImage(user.id, img);
        setPhotoUrl(url);
      }
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  };

  const post = async () => {
    if (busy) return;
    setError(null);
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
    if (showPoll && cleanOptions.length < 2) {
      setError('A poll needs at least 2 options.');
      return;
    }
    if (!showPoll && !text.trim() && !photoUrl) {
      setError('Write something or add a photo first.');
      return;
    }
    setBusy(true);
    try {
      let pollId: string | null = null;
      if (showPoll) {
        pollId = await createPoll({
          question: question.trim() || 'Poll',
          options: cleanOptions,
          multiple,
          endsAt: new Date(Date.now() + DURATIONS[duration].hours * 36e5).toISOString(),
        });
      }
      await createPost({
        content: text.trim() || null,
        mediaUrl: photoUrl,
        audience,
        pollId,
      });
      router.back();
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const chip = (label: string, on: boolean, onPress: () => void, testID: string) => (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: on ? colors.primary : colors.border,
        backgroundColor: on ? colors.primary + '22' : 'transparent',
      }}>
      <AppText variant="caption" tone={on ? 'primary' : 'secondary'}>
        {label}
      </AppText>
    </Pressable>
  );

  return (
    <Screen scroll edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg }}>
        <Pressable testID="compose-close" onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
        <AppText variant="title" style={{ flex: 1 }}>
          Compose
        </AppText>
        <Button label="Post" small onPress={post} disabled={busy} style={{ paddingHorizontal: spacing.xl }} />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md }}>
        <Avatar
          initials={initialsOf(me?.full_name ?? '', me?.username ?? '')}
          color={avatarColor(user?.id ?? 'me')}
          uri={me?.avatar_url}
          size={40}
        />
        <View style={{ gap: spacing.sm }}>
          <AppText variant="bodyBold">{me?.full_name || me?.username || 'You'}</AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {chip('Friends', audience === 'friends', () => setAudience('friends'), 'audience-friends')}
            {chip(
              'Friends & followers',
              audience === 'followers',
              () => setAudience('followers'),
              'audience-followers',
            )}
          </View>
        </View>
      </View>

      <TextInput
        testID="compose-input"
        placeholder="What's on your mind?"
        placeholderTextColor={colors.textSecondary}
        value={text}
        onChangeText={setText}
        multiline
        style={{
          minHeight: 120,
          color: colors.text,
          fontSize: 15,
          lineHeight: 22,
          textAlignVertical: 'top',
          marginBottom: spacing.md,
        }}
      />

      {photo ? (
        <Image
          source={{ uri: photo.uri }}
          style={{ width: '100%', height: 150, borderRadius: radii.lg, backgroundColor: colors.surface }}
          contentFit="cover"
        />
      ) : null}

      {showPoll ? (
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: radii.lg,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing.lg,
            marginBottom: spacing.md,
          }}>
          <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.sm }}>
            Question
          </AppText>
          <TextInput
            testID="poll-question"
            placeholder="Ask something…"
            placeholderTextColor={colors.textSecondary}
            value={question}
            onChangeText={setQuestion}
            style={{
              color: colors.text,
              fontSize: 14,
              backgroundColor: colors.inputBg,
              borderRadius: radii.md,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.md,
              marginBottom: spacing.md,
            }}
          />
          <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.sm }}>
            Options
          </AppText>
          {options.map((opt, i) => (
            <View
              key={i}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                backgroundColor: colors.inputBg,
                borderRadius: radii.md,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: spacing.md,
                marginBottom: spacing.sm,
              }}>
              <TextInput
                testID={`poll-option-${i}`}
                placeholder={`Option ${i + 1}`}
                placeholderTextColor={colors.textSecondary}
                value={opt}
                onChangeText={(v) => setOptions((cur) => cur.map((o, j) => (j === i ? v : o)))}
                style={{ flex: 1, color: colors.text, fontSize: 13, paddingVertical: spacing.md }}
              />
              {options.length > 2 ? (
                <Pressable
                  testID={`poll-remove-${i}`}
                  onPress={() => setOptions((cur) => cur.filter((_, j) => j !== i))}
                  hitSlop={8}>
                  <Ionicons name="close" size={17} color={colors.textSecondary} />
                </Pressable>
              ) : null}
            </View>
          ))}
          {options.length < 4 ? (
            <Pressable
              testID="poll-add-option"
              onPress={() => setOptions((cur) => [...cur, ''])}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                paddingVertical: spacing.sm,
              }}>
              <Ionicons name="add" size={17} color={colors.primary} />
              <AppText variant="caption" tone="primary">
                Add option…
              </AppText>
            </Pressable>
          ) : null}

          <Pressable
            testID="poll-toggle-multiple"
            onPress={() => setMultiple((m) => !m)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              marginTop: spacing.sm,
              paddingVertical: spacing.sm,
            }}>
            <AppText variant="body" style={{ flex: 1 }}>
              Allow multiple choices
            </AppText>
            <View
              style={{
                width: 44,
                height: 26,
                borderRadius: 13,
                backgroundColor: multiple ? colors.primary : colors.border,
                justifyContent: 'center',
                paddingHorizontal: 3,
                alignItems: multiple ? 'flex-end' : 'flex-start',
              }}>
              <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' }} />
            </View>
          </Pressable>

          <Pressable
            testID="poll-duration"
            onPress={() => setDuration((d) => (d + 1) % DURATIONS.length)}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm }}>
            <AppText variant="body" style={{ flex: 1 }}>
              Poll ends in
            </AppText>
            <View
              style={{
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
                borderRadius: radii.pill,
                backgroundColor: colors.primary + '22',
                borderWidth: 1,
                borderColor: colors.primary,
              }}>
              <AppText variant="caption" tone="primary">
                {DURATIONS[duration].label}
              </AppText>
            </View>
          </Pressable>
        </View>
      ) : null}

      {error ? (
        <AppText variant="caption" tone="danger" style={{ marginBottom: spacing.sm }}>
          {error}
        </AppText>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
        <Button label="Photo" variant="ghost" small icon="image-outline" onPress={pick} style={{ flex: 1 }} />
        <Button
          label={showPoll ? 'Remove poll' : 'Add poll'}
          variant="ghost"
          small
          icon="stats-chart-outline"
          onPress={() => setShowPoll((s) => !s)}
          style={{ flex: 1 }}
        />
        <Button label="Post" small onPress={post} disabled={busy} style={{ flex: 1 }} />
      </View>
    </Screen>
  );
}
