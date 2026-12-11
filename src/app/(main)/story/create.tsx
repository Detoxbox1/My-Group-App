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

import { type PickedImage, pickImage, uploadStoryImage, uploadStoryVoice } from '@/lib/media';
import { audienceLabel, createStory, getMyStoryAudience } from '@/lib/stories';
import { userId } from '@/lib/feed';

const MAX_VOICE_SECONDS = 30;

export default function StoryCreateScreen() {
  const { colors } = useTheme();

  const [image, setImage] = useState<PickedImage | null>(null);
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
      if (img) setImage(img);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not add that photo.');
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
      if (voiceUri) {
        const ext = voiceUri.split('?')[0].split('.').pop() || 'webm';
        voiceUrl = await uploadStoryVoice(me, voiceUri, ext);
      }
      await createStory({ content: text, mediaUrl, voiceUrl });
      router.back();
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not share that story.');
      setBusy(false);
    }
  }

  const canShare = !busy && !recording && !!(text.trim() || image || voiceUri);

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
        }}>
        {image ? (
          <Image source={{ uri: image.uri }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
        ) : (
          <LinearGradient
            colors={['#22335F', '#12224A']}
            style={{ position: 'absolute', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="camera" size={34} color="rgba(255,255,255,0.45)" />
          </LinearGradient>
        )}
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
        <Button
          label={recording ? 'Stop' : 'Voice'}
          variant="ghost"
          icon={recording ? 'stop' : 'mic'}
          small
          style={{ flex: 1 }}
          onPress={() => (recording ? stopRecording() : startRecording())}
        />
        <Button label="Text" variant="ghost" icon="chatbubble-ellipses" small style={{ flex: 1 }} onPress={() => textRef.current?.focus()} />
      </View>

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
