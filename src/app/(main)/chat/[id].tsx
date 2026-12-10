import { Ionicons } from '@expo/vector-icons';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { Dialog } from '@/components/ui/dialog';
import { AppText } from '@/components/ui/text';
import {
  deleteMessage,
  fetchMessages,
  formatDay,
  formatTime,
  isOnline,
  markRead,
  sendMediaMessage,
  sendMessage,
  type MessageRow,
} from '@/lib/chat';
import { pickImage, uploadChatImage, uploadVoiceNote } from '@/lib/media';
import { getSupabase as getSupabaseRaw } from '@/lib/supabase';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

const EMOJI_GROUPS: { label: string; emojis: string[] }[] = [
  { label: '😀', emojis: ['😀', '😁', '😂', '🤣', '😊', '😍', '😘', '😜', '🤪', '😎', '🥳', '😅', '🙂', '😉', '😇', '🥰'] },
  { label: '😢', emojis: ['😭', '😢', '😡', '🤯', '😱', '🤗', '🤔', '🤭', '😐', '😬', '🙄', '😴', '😪', '🥺', '😰', '😨'] },
  { label: '👍', emojis: ['👍', '👎', '👌', '✌️', '🤞', '👏', '🙌', '🙏', '🤝', '💪', '🫶', '👋', '🤙', '✋', '🖐️', '☝️'] },
  { label: '❤️', emojis: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '✨'] },
  { label: '🎉', emojis: ['🎉', '🎊', '🎈', '🎁', '🎂', '🏆', '⚽', '🏏', '🎮', '🎵', '🎤', '🎬', '📚', '✈️', '🚀', '🌟'] },
  { label: '🍔', emojis: ['🍔', '🍕', '🍟', '🌮', '🍜', '🍚', '🍗', '🍰', '🍦', '🥤', '☕', '🥭', '🍌', '🍎', '🍇', '🍓'] },
  { label: '🐶', emojis: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🦄'] },
  { label: '💡', emojis: ['💡', '🔥', '⭐', '🌙', '☀️', '🌈', '💧', '⚡', '🌍', '🏠', '📱', '💻', '📷', '🎧', '⏰', '✅'] },
];

const MAX_RECORD_SECONDS = 60;

/** Web playback uses the native <audio> element (full controls). */
function AudioBubbleWeb({ uri, mine }: { uri: string; mine: boolean }) {
  const AudioTag = 'audio' as unknown as ComponentType<{ controls?: boolean; src?: string; style?: unknown }>;
  return (
    <AudioTag
      controls
      src={uri}
      style={{ width: 210, height: 40, opacity: mine ? 0.95 : 1, borderRadius: 8 }}
    />
  );
}

/** Native playback uses expo-audio. */
function AudioBubbleNative({ uri, mine }: { uri: string; mine: boolean }) {
  const player = useAudioPlayer(uri);
  const [playing, setPlaying] = useState(false);
  return (
    <Pressable
      onPress={() => {
        if (playing) {
          player.pause();
          setPlaying(false);
        } else {
          player.play();
          setPlaying(true);
        }
      }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 150 }}>
      <Ionicons name={playing ? 'pause-circle' : 'play-circle'} size={30} color={mine ? '#FFFFFF' : '#086BFA'} />
      <AppText variant="tiny" style={{ color: mine ? 'rgba(255,255,255,0.85)' : undefined }} tone={mine ? undefined : 'secondary'}>
        Voice message
      </AppText>
    </Pressable>
  );
}

/** Image bubble with a friendly fallback if the file can't load. */
function ChatImage({ uri, mine }: { uri: string; mine: boolean }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <View
        style={{
          width: 220,
          height: 120,
          borderRadius: 12,
          backgroundColor: mine ? 'rgba(255,255,255,0.12)' : colors.inputBg,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
        }}>
        <Ionicons name="image-outline" size={24} color={mine ? '#FFFFFF' : colors.textSecondary} />
        <AppText variant="tiny" tone={mine ? undefined : 'secondary'} style={mine ? { color: 'rgba(255,255,255,0.85)' } : undefined}>
          Photo unavailable
        </AppText>
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={{ width: 220, height: 260, borderRadius: 12, backgroundColor: mine ? 'rgba(255,255,255,0.12)' : colors.inputBg }}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

export default function ChatRoom() {
  const { colors } = useTheme();
  const params = useLocalSearchParams();
  const convId = String(params.id);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [input, setInput] = useState('');
  const [meId, setMeId] = useState<string>('');
  const [otherReadAt, setOtherReadAt] = useState<string | null>(null);
  const [typingName, setTypingName] = useState('');
  const [note, setNote] = useState('');
  const [mounted, setMounted] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [emojiCat, setEmojiCat] = useState(0);
  const [fullImage, setFullImage] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ title: string; message: string } | null>(null);
  const [busyMedia, setBusyMedia] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const lastTypingSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const name = params.name ? String(params.name) : 'Chat';
  const avatar = params.avatar ? String(params.avatar) : null;
  const lastSeen = params.lastSeen ? String(params.lastSeen) : null;
  // Date.now() must not run during SSR/first render (hydration mismatch) — gate it.
  const online = mounted && isOnline(lastSeen);

  useEffect(() => {
    setMounted(true);
  }, []);

  // ---- initial load + identity ----
  useEffect(() => {
    const s = getSupabaseRaw();
    if (!s) return;
    let alive = true;
    (async () => {
      try {
        const {
          data: { user },
        } = await s.auth.getUser();
        if (alive && user) setMeId(user.id);
        const feed = await fetchMessages(convId);
        if (!alive) return;
        setMessages(feed);
        setOtherReadAt(feed.find((m) => m.other_read_at)?.other_read_at ?? null);
        const latest = feed.find((m) => m.sender_id !== user?.id);
        if (latest) markRead(convId, latest.id).catch(() => {});
      } catch (e) {
        if (alive) setNote(e instanceof Error ? e.message : 'Could not load the chat.');
      }
    })();
    return () => {
      alive = false;
    };
  }, [convId]);

  // ---- realtime: new messages, read receipts, typing ----
  useEffect(() => {
    const s = getSupabaseRaw();
    if (!s) return;
    const ch = s
      .channel(`chat-${convId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${convId}` },
        (payload) => {
          const m = payload.new as unknown as MessageRow;
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [m, ...prev]));
          if (m.sender_id !== meId) {
            markRead(convId, m.id).catch(() => {});
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversation_participants', filter: `conversation_id=eq.${convId}` },
        () => {
          fetchMessages(convId, undefined, 1)
            .then((f) => setOtherReadAt(f.find((m) => m.other_read_at)?.other_read_at ?? otherReadAt))
            .catch(() => {});
        }
      )
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const p = payload as { user_id: string; name: string };
        if (p.user_id === meId) return;
        setTypingName(p.name || name);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setTypingName(''), 3000);
      })
      .subscribe();
    return () => {
      s.removeChannel(ch);
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convId, meId]);

  const broadcastTyping = useCallback(() => {
    const s = getSupabaseRaw();
    if (!s || !meId) return;
    const now = Date.now();
    if (now - lastTypingSent.current < 1500) return;
    lastTypingSent.current = now;
    s.channel(`chat-${convId}`).send({
      type: 'broadcast',
      event: 'typing',
      payload: { user_id: meId, name: 'Someone' },
    });
  }, [convId, meId]);

  function optimisticMessage(fields: Partial<MessageRow>): MessageRow {
    return {
      id: `temp-${Date.now()}`,
      sender_id: meId,
      sender_name: 'Me',
      sender_avatar: null,
      content: null,
      media_url: null,
      media_type: null,
      reply_to_id: null,
      reply_preview: null,
      created_at: new Date().toISOString(),
      edited_at: null,
      deleted_at: null,
      other_read_at: null,
      ...fields,
    };
  }

  async function handleSend() {
    const text = input.trim();
    if (!text) return;
    setInput('');
    setNote('');
    const optimistic = optimisticMessage({ content: text });
    setMessages((prev) => [optimistic, ...prev]);
    try {
      const sent = await sendMessage(convId, text);
      setMessages((prev) => {
        // The realtime echo of our own insert can land first — never create a duplicate.
        if (prev.some((x) => x.id === sent.id)) {
          return prev.filter((m) => m.id !== optimistic.id);
        }
        return prev.map((m) => (m.id === optimistic.id ? { ...m, id: sent.id, created_at: sent.created_at } : m));
      });
      markRead(convId, sent.id).catch(() => {});
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setNote(e instanceof Error ? e.message : 'Message failed to send.');
    }
  }

  async function sendMedia(media: { url: string; type: 'image' | 'voice'; caption?: string }) {
    const optimistic = optimisticMessage({ content: media.caption ?? null, media_url: media.url, media_type: media.type });
    setMessages((prev) => [optimistic, ...prev]);
    try {
      const sent = await sendMediaMessage(convId, media);
      setMessages((prev) => {
        if (prev.some((x) => x.id === sent.id)) {
          return prev.filter((m) => m.id !== optimistic.id);
        }
        return prev.map((m) => (m.id === optimistic.id ? { ...m, id: sent.id, created_at: sent.created_at } : m));
      });
      markRead(convId, sent.id).catch(() => {});
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setNote(e instanceof Error ? e.message : 'Could not send the media.');
    }
  }

  async function handlePickImage(source: 'library' | 'camera') {
    setNote('');
    setBusyMedia(true);
    try {
      const image = await pickImage(source);
      if (!image) return; // user cancelled
      const url = await uploadChatImage(meId, image);
      await sendMedia({ url, type: 'image' });
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not send that photo.');
    } finally {
      setBusyMedia(false);
    }
  }

  async function startRecording() {
    setNote('');
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setNote('Microphone permission is needed for voice messages.');
        return;
      }
      setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      setRecSeconds(0);
      recTimer.current = setInterval(() => {
        setRecSeconds((s) => {
          if (s + 1 >= MAX_RECORD_SECONDS) {
            stopAndSendRecording();
            return s;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setNote('Recording is not available here yet.');
    }
  }

  function clearRecTimer() {
    if (recTimer.current) {
      clearInterval(recTimer.current);
      recTimer.current = null;
    }
  }

  async function stopAndSendRecording() {
    if (!recording) return;
    setRecording(false);
    clearRecTimer();
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) throw new Error('No audio captured.');
      const ext = uri.split('?')[0].split('.').pop() || 'webm';
      const url = await uploadVoiceNote(meId, uri, ext);
      await sendMedia({ url, type: 'voice' });
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not send the voice note.');
    }
  }

  function cancelRecording() {
    setRecording(false);
    clearRecTimer();
    recorder.stop().catch(() => {});
    setNote('Recording cancelled.');
  }

  useEffect(() => () => clearRecTimer(), []);

  function handleDelete(m: MessageRow) {
    if (m.sender_id !== meId || m.deleted_at) return;
    deleteMessage(m.id)
      .then(() =>
        setMessages((prev) =>
          prev.map((x) => (x.id === m.id ? { ...x, deleted_at: new Date().toISOString(), content: null } : x))
        )
      )
      .catch(() => setNote('Could not delete that message.'));
  }

  const renderItem = ({ item, index }: { item: MessageRow; index: number }) => {
    const mine = item.sender_id === meId;
    const prev = messages[index + 1]; // older (list is inverted)
    const newDay = !prev || formatDay(prev.created_at) !== formatDay(item.created_at);
    const seen = !!otherReadAt && new Date(item.created_at) <= new Date(otherReadAt);
    return (
      <View>
        {newDay ? (
          <View style={{ alignItems: 'center', marginVertical: spacing.lg }}>
            <View
              style={{
                backgroundColor: colors.inputBg,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.lg,
                paddingVertical: 5,
              }}>
              <AppText variant="tiny" tone="secondary">
                {formatDay(item.created_at)}
              </AppText>
            </View>
          </View>
        ) : null}

        <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginBottom: spacing.sm }}>
          {item.reply_preview ? (
            <View
              style={{
                backgroundColor: colors.inputBg,
                borderLeftWidth: 3,
                borderLeftColor: colors.primary,
                borderRadius: 8,
                padding: spacing.sm,
                marginBottom: 4,
                maxWidth: '80%',
              }}>
              <AppText variant="tiny" tone="primary" style={{ fontWeight: '700' }}>
                Reply
              </AppText>
              <AppText variant="tiny" tone="secondary" numberOfLines={1}>
                {item.reply_preview}
              </AppText>
            </View>
          ) : null}

          {mine ? (
            <Pressable onLongPress={() => handleDelete(item)}>
              <LinearGradient
                colors={[...gradient.brand]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  maxWidth: 300,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md,
                  borderRadius: radii.xl,
                  borderBottomRightRadius: 6,
                }}>
                {item.deleted_at ? (
                  <AppText variant="caption" style={{ color: 'rgba(255,255,255,0.75)', fontStyle: 'italic' }}>
                    Message deleted
                  </AppText>
                ) : (
                  <>
                    {item.media_type === 'image' && item.media_url ? (
                      <Pressable onPress={() => setFullImage(item.media_url)}>
                        <ChatImage uri={item.media_url} mine />
                      </Pressable>
                    ) : null}
                    {item.media_type === 'voice' && item.media_url ? (
                      <AudioBubbleWebOnly uri={item.media_url} mine />
                    ) : null}
                    {item.content ? (
                      <AppText variant="body" style={{ color: '#FFFFFF', marginTop: item.media_url ? spacing.sm : 0 }}>
                        {item.content}
                      </AppText>
                    ) : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 4, gap: 4 }}>
                      {item.edited_at && !item.deleted_at ? (
                        <AppText variant="tiny" style={{ color: 'rgba(255,255,255,0.7)' }}>
                          edited
                        </AppText>
                      ) : null}
                      <AppText variant="tiny" style={{ color: 'rgba(255,255,255,0.7)' }}>
                        {formatTime(item.created_at)}
                      </AppText>
                      <Ionicons
                        name={seen ? 'checkmark-done' : 'checkmark'}
                        size={13}
                        color={seen ? '#8FD0FF' : 'rgba(255,255,255,0.75)'}
                      />
                    </View>
                  </>
                )}
              </LinearGradient>
            </Pressable>
          ) : (
            <View
              style={{
                maxWidth: 300,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                borderRadius: radii.xl,
                borderBottomLeftRadius: 6,
              }}>
              {item.deleted_at ? (
                <AppText variant="caption" tone="secondary" style={{ fontStyle: 'italic' }}>
                  Message deleted
                </AppText>
              ) : (
                <>
                  {item.media_type === 'image' && item.media_url ? (
                    <Pressable onPress={() => setFullImage(item.media_url)}>
                      <ChatImage uri={item.media_url} mine={false} />
                    </Pressable>
                  ) : null}
                  {item.media_type === 'voice' && item.media_url ? (
                    <AudioBubbleWebOnly uri={item.media_url} mine={false} />
                  ) : null}
                  {item.content ? (
                    <AppText variant="body" style={{ marginTop: item.media_url ? spacing.sm : 0 }}>
                      {item.content}
                    </AppText>
                  ) : null}
                  <AppText variant="tiny" tone="secondary" style={{ alignSelf: 'flex-end', marginTop: 4 }}>
                    {formatTime(item.created_at)}
                  </AppText>
                </>
              )}
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* Header */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            gap: spacing.md,
          }}>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          <Avatar initials={name.slice(0, 2).toUpperCase()} color={colors.primary} uri={avatar} size={40} online={online} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyBold" numberOfLines={1}>
              {name}
            </AppText>
            <AppText variant="tiny" tone={typingName ? 'primary' : 'secondary'}>
              {typingName ? `${typingName.split(' ')[0]} is typing…` : online ? 'online' : ''}
            </AppText>
          </View>
          <Pressable
            hitSlop={8}
            onPress={() =>
              setDialog({
                title: 'Voice & video calls',
                message: 'Calls are planned for v1.5 — right after chat, media, and safety are solid.',
              })
            }>
            <Ionicons name="call-outline" size={20} color={colors.textSecondary} />
          </Pressable>
          <Pressable
            hitSlop={8}
            onPress={() =>
              setDialog({
                title: 'Voice & video calls',
                message: 'Calls are planned for v1.5 — right after chat, media, and safety are solid.',
              })
            }>
            <Ionicons name="videocam-outline" size={22} color={colors.textSecondary} />
          </Pressable>
        </View>

        {/* Messages */}
        <FlatList
          data={messages}
          inverted
          keyExtractor={(m) => m.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={{ transform: [{ scaleY: -1 }], alignItems: 'center', marginTop: spacing.xxxl }}>
              <Ionicons name="chatbubbles-outline" size={44} color={colors.textSecondary} />
              <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.md }}>
                No messages yet — say hello! 👋
              </AppText>
            </View>
          }
        />

        {/* Typing bubble */}
        {typingName ? (
          <View style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xs }}>
            <View
              style={{
                alignSelf: 'flex-start',
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: radii.lg,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                flexDirection: 'row',
                gap: 4,
              }}>
              <AppText variant="body" tone="secondary">
                •••
              </AppText>
            </View>
          </View>
        ) : null}

        {note ? (
          <AppText variant="tiny" tone="secondary" style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xs }}>
            {note}
          </AppText>
        ) : null}

        {/* Emoji picker */}
        {showEmoji ? (
          <View style={{ height: 230, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 6 }}>
              {EMOJI_GROUPS.map((g, i) => (
                <Pressable key={g.label} onPress={() => setEmojiCat(i)} hitSlop={6}>
                  <AppText variant="body" style={{ opacity: emojiCat === i ? 1 : 0.4 }}>
                    {g.label}
                  </AppText>
                </Pressable>
              ))}
            </View>
            <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.sm }}>
              {EMOJI_GROUPS[emojiCat].emojis.map((e) => (
                <Pressable
                  key={e}
                  onPress={() => setInput((t) => t + e)}
                  style={{ width: '12.5%', alignItems: 'center', paddingVertical: spacing.sm }}>
                  <AppText variant="title">{e}</AppText>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Input bar */}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {recording ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}>
              <Pressable hitSlop={8} onPress={cancelRecording}>
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </Pressable>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF4B4B' }} />
                <AppText variant="caption" tone="danger">
                  Recording… 0:{String(recSeconds).padStart(2, '0')} / 1:00
                </AppText>
              </View>
              <Pressable
                onPress={stopAndSendRecording}
                style={{ borderRadius: 22, overflow: 'hidden' }}>
                <LinearGradient
                  colors={[...gradient.brand]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
                </LinearGradient>
              </Pressable>
            </View>
          ) : (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}>
              <Pressable hitSlop={6} onPress={() => setShowEmoji((s) => !s)}>
                <Ionicons name={showEmoji ? 'happy' : 'happy-outline'} size={22} color={showEmoji ? colors.primary : colors.textSecondary} />
              </Pressable>
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: colors.inputBg,
                  borderRadius: radii.pill,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingHorizontal: spacing.lg,
                }}>
                <TextInput
                  placeholder="Message…"
                  placeholderTextColor={colors.textSecondary}
                  value={input}
                  onChangeText={(t) => {
                    setInput(t);
                    broadcastTyping();
                  }}
                  style={{ flex: 1, color: colors.text, fontSize: 15, paddingVertical: spacing.md }}
                  multiline
                />
              </View>
              <Pressable hitSlop={6} disabled={busyMedia} onPress={() => handlePickImage('library')}>
                <Ionicons name="image-outline" size={22} color={busyMedia ? colors.border : colors.textSecondary} />
              </Pressable>
              <Pressable hitSlop={6} disabled={busyMedia} onPress={() => handlePickImage('camera')}>
                <Ionicons name="camera-outline" size={22} color={busyMedia ? colors.border : colors.textSecondary} />
              </Pressable>
              <Pressable hitSlop={6} onPress={startRecording}>
                <Ionicons name="mic-outline" size={22} color={colors.textSecondary} />
              </Pressable>
              <Pressable
                onPress={handleSend}
                disabled={!input.trim()}
                style={{ opacity: input.trim() ? 1 : 0.45, borderRadius: 22, overflow: 'hidden' }}>
                <LinearGradient
                  colors={[...gradient.brand]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
                </LinearGradient>
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Fullscreen image viewer */}
      <Modal visible={!!fullImage} transparent animationType="fade" onRequestClose={() => setFullImage(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' }}
          onPress={() => setFullImage(null)}>
          <Image source={{ uri: fullImage ?? '' }} style={{ width: '92%', height: '80%' }} resizeMode="contain" />
          <AppText variant="caption" style={{ color: '#FFFFFF', marginTop: spacing.lg }}>
            Tap anywhere to close
          </AppText>
        </Pressable>
      </Modal>

      {/* Roadmap dialog (calls) */}
      <Dialog
        visible={!!dialog}
        icon="call-outline"
        title={dialog?.title ?? ''}
        message={dialog?.message ?? ''}
        onClose={() => setDialog(null)}
      />
    </View>
  );
}

/** Platform-split audio bubble (hooks live in child components). */
function AudioBubbleWebOnly({ uri, mine }: { uri: string; mine: boolean }) {
  if (Platform.OS === 'web') return <AudioBubbleWeb uri={uri} mine={mine} />;
  return <AudioBubbleNative uri={uri} mine={mine} />;
}
