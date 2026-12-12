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
import { VideoSurface } from '@/components/media/video-surface';
import { MAX_POST_VIDEO_SECONDS, pickImage, pickVideo, uploadPostImage, uploadPostVideo, deleteUploadedMedia, releasePickedVideo, type PickedImage, type PickedVideo } from '@/lib/media';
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
  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [showPoll, setShowPoll] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [multiple, setMultiple] = useState(false);
  const [duration, setDuration] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<{ full_name: string; username: string; avatar_url: string | null } | null>(null);

  useEffect(() => () => {
    if (video) void releasePickedVideo(video);
  }, [video]);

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
      setError(null);
      setMediaBusy(true);
      void deleteUploadedMedia(videoUrl).catch(() => {});
      setVideo(null);
      setVideoUrl(null);
      setPhoto(img);
      setPhotoUrl(null);
      if (!user) throw new Error('Sign in before uploading media.');
      setPhotoUrl(await uploadPostImage(user.id, img));
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setMediaBusy(false);
    }
  };

  const pickClip = async () => {
    try {
      const clip = await pickVideo(MAX_POST_VIDEO_SECONDS);
      if (!clip) return;
      setError(null);
      setMediaBusy(true);
      void deleteUploadedMedia(photoUrl).catch(() => {});
      setPhoto(null);
      setPhotoUrl(null);
      setVideo(clip);
      setVideoUrl(null);
      if (!user) throw new Error('Sign in before uploading media.');
      setVideoUrl(await uploadPostVideo(user.id, clip));
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setMediaBusy(false);
    }
  };

  const removeMedia = async () => {
    const uploadedUrl = videoUrl ?? photoUrl;
    setPhoto(null);
    setPhotoUrl(null);
    setVideo(null);
    setVideoUrl(null);
    void deleteUploadedMedia(uploadedUrl).catch(() => {});
  };

  const post = async () => {
    if (busy || mediaBusy) return;
    setError(null);
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
    if (showPoll && cleanOptions.length < 2) {
      setError('A poll needs at least 2 options.');
      return;
    }
    if (mediaBusy || (photo && !photoUrl) || (video && !videoUrl)) {
      setError('Wait for the media upload to finish.');
      return;
    }
    if (!showPoll && !text.trim() && !photoUrl && !videoUrl) {
      setError('Write something or add a photo or video first.');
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
        mediaUrl: videoUrl ?? photoUrl,
        mediaType: videoUrl ? 'video' : photoUrl ? 'image' : null,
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
          Create post
        </AppText>
        <Button label="Post" small onPress={post} disabled={busy || mediaBusy || (!!photo && !photoUrl) || (!!video && !videoUrl)} style={{ paddingHorizontal: spacing.xl }} />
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

      <View style={{ backgroundColor: colors.inputBg, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingTop: spacing.md, marginBottom: spacing.md }}>
        <TextInput
          testID="compose-input"
          placeholder="What's on your mind?"
          placeholderTextColor={colors.textSecondary}
          value={text}
          onChangeText={setText}
          multiline
          style={{
            minHeight: 96,
            color: colors.text,
            fontSize: 15,
            lineHeight: 23,
            textAlignVertical: 'top',
          }}
        />
        <AppText tone="secondary" style={{ fontSize: 10, marginBottom: spacing.md }}>Share a thought, moment, or question with your people.</AppText>
      </View>

      {photo ? (
        <View style={{ position: 'relative', marginBottom: spacing.md }} testID="compose-photo-preview">
          <Image
            source={{ uri: photo.uri }}
            style={{ width: '100%', height: 190, borderRadius: radii.lg, backgroundColor: colors.surface }}
            contentFit="cover"
          />
          <View style={{ position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 9, paddingVertical: 6, borderRadius: radii.pill, backgroundColor: 'rgba(7,19,43,0.82)' }}>
            <AppText style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>{mediaBusy ? 'Uploading photo…' : 'Photo ready to share'}</AppText>
            <Pressable onPress={removeMedia} hitSlop={8} testID="compose-media-remove"><Ionicons name="close-circle" size={17} color="#fff" /></Pressable>
          </View>
        </View>
      ) : video ? (
        <View style={{ position: 'relative', marginBottom: spacing.md }} testID="compose-video-preview">
          <VideoSurface uri={video.uri} style={{ width: '100%', height: 210, borderRadius: radii.lg, backgroundColor: colors.surface }} contentFit="cover" autoPlay loop muted testID="compose-video-player" />
          <View style={{ position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 9, paddingVertical: 6, borderRadius: radii.pill, backgroundColor: 'rgba(7,19,43,0.82)' }}>
            <AppText style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>{mediaBusy ? 'Uploading video…' : `Video ready · ${Math.round(video.durationMs / 1000)}s · ${(video.sizeBytes / (1024 * 1024)).toFixed(1)} MB`}</AppText>
            <Pressable onPress={removeMedia} hitSlop={8} testID="compose-media-remove"><Ionicons name="close-circle" size={17} color="#fff" /></Pressable>
          </View>
        </View>
      ) : null}
      {video ? (
        <AppText tone="secondary" style={{ fontSize: 10, marginTop: -spacing.sm, marginBottom: spacing.md }} testID="video-privacy-note">
          Privacy pass removes common location, device, and date tags. Codec-level tags may remain.
        </AppText>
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
        <Button label={photo ? 'Replace photo' : 'Photo'} variant="ghost" small icon="image-outline" onPress={pick} disabled={busy || mediaBusy} style={{ flex: 1 }} />
        <Button label={video ? 'Replace video' : 'Video'} variant="ghost" small icon="play-circle-outline" onPress={pickClip} disabled={busy || mediaBusy} style={{ flex: 1 }} testID="compose-video-pick" />
        <Button
          label={showPoll ? 'Remove poll' : 'Add poll'}
          variant="ghost"
          small
          icon="stats-chart-outline"
          onPress={() => setShowPoll((s) => !s)}
          disabled={busy || mediaBusy}
          style={{ flex: 1 }}
        />
      </View>
      <View style={{ marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <AppText tone="secondary" style={{ flex: 1, fontSize: 10 }}>MP4 or MOV · up to 3 min · 50 MB max</AppText>
        <Button label={busy ? 'Posting…' : mediaBusy ? 'Uploading…' : 'Share post'} small onPress={post} disabled={busy || mediaBusy || (!!photo && !photoUrl) || (!!video && !videoUrl)} style={{ paddingHorizontal: spacing.xl }} testID="compose-submit" />
      </View>
    </Screen>
  );
}
