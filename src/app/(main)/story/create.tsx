/**
 * Story composer (mockup A2) — photo canvas + tap-to-edit text layer,
 * optional ≤30 s voice note, audience chip (story_privacy setting).
 * Share → stories row → back to the Feed (rail refreshes via useFocusEffect).
 */
import { Ionicons } from '@expo/vector-icons';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { type ElementRef, useEffect, useRef, useState } from 'react';
import { Image, Pressable, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { type PickedImage, type PickedVideo, MAX_STORY_VIDEO_SECONDS, pickImage, pickVideo, uploadStoryImage, uploadStoryVideo, uploadStoryVoice, releasePickedVideo } from '@/lib/media';
import { VideoSurface } from '@/components/media/video-surface';
import { audienceLabel, createStory, getMyStoryAudience } from '@/lib/stories';
import { userId } from '@/lib/feed';

const MAX_VOICE_SECONDS = 30;

export default function StoryCreateScreen() {
  const { colors } = useTheme();

  const [image, setImage] = useState<PickedImage | null>(null);
  const [video, setVideo] = useState<PickedVideo | null>(null);
  const [text, setText] = useState('');
  const [voiceUri, setVoiceUri] = useState<string | null>(null);
  const [voiceSecs, setVoiceSecs] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recSecs, setRecSecs] = useState(0);
  const [audience, setAudience] = useState<'friends' | 'followers' | 'everyone'>('friends');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const textRef = useRef<ElementRef<typeof TextInput> | null>(null);
  const recTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  useEffect(() => {
    getMyStoryAudience().then(setAudience).catch(() => {});
    return () => clearRecTimer();
  }, []);

  useEffect(() => () => {
    if (video) void releasePickedVideo(video);
  }, [video]);

  function clearRecTimer() {
    if (recTimer.current) {
      clearInterval(recTimer.current);
      recTimer.current = null;
    }
  }

  async function handlePhoto() {
    setNote('');
    try {
      const img = await pickImage('library');
      if (img) {
        setImage(img);
        setVideo(null);
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not add that photo.');
    }
  }

  async function handleVideo() {
    setNote('');
    try {
      const clip = await pickVideo(MAX_STORY_VIDEO_SECONDS);
      if (clip) {
        setVideo(clip);
        setImage(null);
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not add that video.');
    }
  }

  async function startRecording() {
    setNote('');
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setNote('Microphone permission is needed for voice notes.');
        return;
      }
      setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      setRecSecs(0);
      recTimer.current = setInterval(() => {
        setRecSecs((s) => {
          if (s + 1 >= MAX_VOICE_SECONDS) {
            void stopRecording();
            return s;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setNote('Recording is not available here yet.');
    }
  }

  async function stopRecording() {
    if (!recording) return;
    setRecording(false);
    clearRecTimer();
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) throw new Error('No audio captured.');
      setVoiceUri(uri);
      setVoiceSecs(recSecs);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not record the voice note.');
    }
  }

  function cancelRecording() {
    setRecording(false);
    clearRecTimer();
    recorder.stop().catch(() => {});
  }

  async function handleShare() {
    if (busy) return;
    setNote('');
    setBusy(true);
    try {
      const me = await userId();
      if (!me) throw new Error('Not signed in.');
      let mediaUrl: string | null = null;
      let voiceUrl: string | null = null;
      if (image) mediaUrl = await uploadStoryImage(me, image);
      if (video) mediaUrl = await uploadStoryVideo(me, video);
      if (voiceUri) {
        const ext = voiceUri.split('?')[0].split('.').pop() || 'webm';
        voiceUrl = await uploadStoryVoice(me, voiceUri, ext);
      }
      await createStory({ content: text, mediaUrl, mediaType: video ? 'video' : image ? 'image' : null, voiceUrl });
      router.back();
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not share that story.');
      setBusy(false);
    }
  }

  const canShare = !busy && !recording && !!(text.trim() || image || video || voiceUri);

  return (
    <Screen style={{ flex: 1 }}>
      {/* header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg }}>
        <IconButton icon="close" onPress={() => router.back()} testID="story-create-close" />
        <AppText variant="subtitle">New story</AppText>
        <Button label={busy ? 'Sharing…' : 'Share'} small onPress={handleShare} disabled={!canShare} />
      </View>

      {/* canvas */}
      <View
        style={{
          flex: 1,
          marginTop: spacing.lg,
          borderRadius: 16,
          overflow: 'hidden',
          minHeight: 260,
          backgroundColor: colors.inputBg,
          borderWidth: 1,
          borderColor: colors.border,
        }}
        testID="story-create-canvas">
        {video ? (
          <VideoSurface
            uri={video.uri}
            style={{ position: 'absolute', width: '100%', height: '100%' }}
            contentFit="cover"
            autoPlay
            loop
            muted
            testID="story-video-preview"
          />
        ) : image ? (
          <Image source={{ uri: image.uri }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
        ) : (
          <LinearGradient
            colors={['#22335F', '#12224A']}
            style={{ position: 'absolute', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="camera" size={34} color="rgba(255,255,255,0.45)" />
          </LinearGradient>
        )}
        {video ? (
          <View style={{ position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(7,19,43,0.78)', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 9 }} testID="story-video-meta">
            <AppText style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>{`${Math.round(video.durationMs / 1000)}s · ${(video.sizeBytes / (1024 * 1024)).toFixed(1)} MB`}</AppText>
            <Pressable onPress={() => setVideo(null)} hitSlop={8} testID="story-video-remove">
              <Ionicons name="close-circle" size={16} color="#fff" />
            </Pressable>
          </View>
        ) : null}
        {/* tap-to-edit text layer */}
        <View style={{ position: 'absolute', left: 12, right: 12, bottom: voiceUri || recording ? 46 : 12 }}>
          <TextInput
            ref={textRef}
            value={text}
            onChangeText={setText}
            placeholder="Tap to add text…"
            placeholderTextColor="rgba(255,255,255,0.65)"
            multiline
            maxLength={500}
            testID="story-text-input"
            style={{
              backgroundColor: 'rgba(7,19,43,0.55)',
              borderRadius: 10,
              padding: 10,
              color: '#FFFFFF',
              fontSize: 13,
              fontWeight: '600',
              maxHeight: 110,
            }}
          />
        </View>
        {/* voice pill */}
        {recording || voiceUri ? (
          <View
            style={{
              position: 'absolute',
              left: 12,
              bottom: 10,
              backgroundColor: recording ? 'rgba(255,71,87,0.9)' : 'rgba(116,43,235,0.85)',
              borderRadius: 999,
              paddingVertical: 6,
              paddingHorizontal: 11,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
            testID="story-voice-pill">
            <Ionicons name={recording ? 'mic' : 'musical-notes'} size={13} color="#fff" />
            <AppText style={{ color: '#fff', fontSize: 10.5, fontWeight: '700' }}>
              {recording ? `Recording · 0:${String(recSecs).padStart(2, '0')}` : `Voice note · 0:${String(voiceSecs).padStart(2, '0')}`}
            </AppText>
            {recording ? (
              <Pressable onPress={cancelRecording} testID="story-voice-cancel">
                <Ionicons name="close" size={13} color="#fff" />
              </Pressable>
            ) : (
              <Pressable onPress={() => { setVoiceUri(null); setVoiceSecs(0); }} testID="story-voice-remove">
                <Ionicons name="trash" size={13} color="#fff" />
              </Pressable>
            )}
          </View>
        ) : null}
      </View>

      {/* tools */}
      <AppText tone="secondary" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>
        Tools
      </AppText>
      <View style={{ flexDirection: 'row', gap: 9 }}>
        <Button label="Photo" variant="ghost" icon="image" small style={{ flex: 1 }} onPress={handlePhoto} />
        <Button label="Video" variant="ghost" icon="play-circle" small style={{ flex: 1 }} onPress={handleVideo} testID="story-video-pick" />
        <Button
          label={recording ? 'Stop' : 'Voice'}
          variant="ghost"
          icon={recording ? 'stop' : 'mic'}
          small
          style={{ flex: 1 }}
          onPress={() => (recording ? stopRecording() : startRecording())}
        />
      </View>
      <AppText tone="secondary" style={{ fontSize: 10, marginTop: spacing.sm }}>
        MP4 or MOV · up to 60 seconds · 50 MB max
      </AppText>
      {video ? (
        <AppText tone="secondary" style={{ fontSize: 10, marginTop: spacing.xs }} testID="video-privacy-note">
          Privacy pass removes common location, device, and date tags. Codec-level tags may remain.
        </AppText>
      ) : null}

      {/* audience chip */}
      <View
        style={{
          marginTop: spacing.lg,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          padding: spacing.md,
          borderRadius: 14,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
        }}
        testID="story-audience">
        <Ionicons name="people" size={20} color={colors.textSecondary} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontWeight: '700' }}>{`Audience: ${audienceLabel(audience)}`}</AppText>
          <AppText tone="secondary" style={{ fontSize: 12 }}>
            Who can see your story
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
      </View>

      {note ? (
        <AppText tone="secondary" center style={{ marginTop: spacing.sm }}>
          {note}
        </AppText>
      ) : null}
    </Screen>
  );
}
