import { Ionicons } from '@expo/vector-icons';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio';
import * as Clipboard from 'expo-clipboard';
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
import { PulseView } from '@/components/ui/motion';
import { AppText } from '@/components/ui/text';
import {
  deleteMessage,
  editMessage,
  fetchMessages,
  formatDay,
  formatTime,
  forwardMessage,
  getConversationMeta,
  isOnline,
  listConversations,
  markRead,
  pinMessage,
  sendMediaMessage,
  sendMessage,
  toggleReaction,
  type ConversationRow,
  type GroupMeta,
  type MessageRow,
  type Reaction,
} from '@/lib/chat';
import { deletePrivateChatMedia, pickImage, resolveChatMediaUrl, uploadChatImage, uploadVoiceNote } from '@/lib/media';
import { colorForId, initialsOf } from '@/lib/profiles';
import { getSupabase as getSupabaseRaw } from '@/lib/supabase';
import { startCall, type CallMode } from '@/lib/calls';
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

const QUICK_REACTIONS = ['❤️', '😂', '👍', '😮', '😢', '🙏', '🔥', '🎉'];
const MAX_RECORD_SECONDS = 60;

function summarizeReactions(reactions: Reaction[], meId: string) {
  const map = new Map<string, { emoji: string; count: number; mine: boolean }>();
  for (const r of reactions) {
    const e = map.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
    e.count += 1;
    if (r.user_id === meId) e.mine = true;
    map.set(r.emoji, e);
  }
  return [...map.values()];
}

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

/** Platform-split audio bubble (hooks live in child components). */
function AudioBubbleWebOnly({ uri, mine }: { uri: string; mine: boolean }) {
  if (Platform.OS === 'web') return <AudioBubbleWeb uri={uri} mine={mine} />;
  return <AudioBubbleNative uri={uri} mine={mine} />;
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

function ActionChip({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        backgroundColor: colors.inputBg,
        borderRadius: radii.lg,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.lg,
      }}>
      <Ionicons name={icon} size={19} color={danger ? '#FF5A5F' : colors.primary} />
      <AppText variant="caption" style={danger ? { color: '#FF5A5F' } : undefined}>
        {label}
      </AppText>
    </Pressable>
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
  const [callStarting, setCallStarting] = useState(false);
  const [busyMedia, setBusyMedia] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [actionMsg, setActionMsg] = useState<MessageRow | null>(null);
  const [replyTo, setReplyTo] = useState<MessageRow | null>(null);
  const [editing, setEditing] = useState<MessageRow | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [forwardMsg, setForwardMsg] = useState<MessageRow | null>(null);
  const [forwardList, setForwardList] = useState<ConversationRow[]>([]);
  const [forwardLoading, setForwardLoading] = useState(false);
  const [gMeta, setGMeta] = useState<GroupMeta | null>(null);
  const listRef = useRef<FlatList<MessageRow>>(null);
  const lastTypingSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const name = params.name ? String(params.name) : 'Chat';
  const avatar = params.avatar ? String(params.avatar) : null;
  const otherId = params.otherId ? String(params.otherId) : '';
  const lastSeen = params.lastSeen ? String(params.lastSeen) : null;
  // Date.now() must not run during SSR/first render (hydration mismatch) — gate it.
  const online = mounted && isOnline(lastSeen);

  async function beginCall(mode: CallMode) {
    if (!otherId || callStarting) return;
    setCallStarting(true);
    try {
      const call = await startCall(convId, otherId, mode);
      router.push({ pathname: '/(main)/call/[id]', params: { id: call.id } });
    } catch (e) {
      setDialog({ title: 'Could not start call', message: e instanceof Error ? e.message : 'Please try again.' });
    } finally { setCallStarting(false); }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      setMounted(true);
    }, 0);
    return () => clearTimeout(t);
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

  // ---- realtime: new/edited messages, reactions, read receipts, typing ----
  useEffect(() => {
    const s = getSupabaseRaw();
    if (!s) return;
    const mergeReaction = (messageId: string, r: Reaction) =>
      setMessages((prev) =>
        prev.map((x) =>
          x.id === messageId
            ? {
                ...x,
                reactions: [...(x.reactions ?? []).filter((q) => !(q.emoji === r.emoji && q.user_id === r.user_id)), r],
              }
            : x
        )
      );
    const dropReaction = (messageId: string, r: Reaction) =>
      setMessages((prev) =>
        prev.map((x) =>
          x.id === messageId
            ? { ...x, reactions: (x.reactions ?? []).filter((q) => !(q.emoji === r.emoji && q.user_id === r.user_id)) }
            : x
        )
      );

    const ch = s
      .channel(`chat-${convId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${convId}` },
        (payload) => {
          const m = payload.new as unknown as MessageRow;
          void (async () => {
            let mediaUrl = m.media_url;
            if (m.media_url) {
              try { mediaUrl = await resolveChatMediaUrl(m.media_url); } catch { mediaUrl = null; }
            }
            const hydrated = { ...m, media_url: mediaUrl, media_storage_path: m.media_url, reactions: m.reactions ?? [] };
            setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [hydrated, ...prev]));
          })();
          if (m.sender_id !== meId) {
            markRead(convId, m.id).catch(() => {});
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${convId}` },
        (payload) => {
          const u = payload.new as unknown as MessageRow;
          setMessages((prev) =>
            prev.map((x) =>
              x.id === u.id
                ? {
                    ...x,
                    content: u.content,
                    media_type: u.media_type ?? x.media_type,
                    edited_at: u.edited_at,
                    deleted_at: u.deleted_at,
                  }
                : x
            )
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'message_reactions' },
        (payload) => {
          const r = payload.new as unknown as Reaction & { message_id: string };
          mergeReaction(r.message_id, { emoji: r.emoji, user_id: r.user_id });
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'message_reactions' },
        (payload) => {
          const r = payload.old as unknown as Reaction & { message_id: string };
          dropReaction(r.message_id, { emoji: r.emoji, user_id: r.user_id });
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
      reactions: [],
      ...fields,
    };
  }

  function settleMessage(optimisticId: string, sent: { id: string; created_at: string }) {
    setMessages((prev) => {
      // The realtime echo of our own insert can land first — never create a duplicate.
      if (prev.some((x) => x.id === sent.id)) {
        return prev.filter((m) => m.id !== optimisticId);
      }
      return prev.map((m) => (m.id === optimisticId ? { ...m, id: sent.id, created_at: sent.created_at } : m));
    });
  }

  async function handleSend() {
    const text = input.trim();
    if (!text) return;

    if (editing) {
      const target = editing;
      const newContent = text;
      setEditing(null);
      setInput('');
      setNote('');
      try {
        await editMessage(target.id, newContent);
        setMessages((prev) =>
          prev.map((x) => (x.id === target.id ? { ...x, content: newContent, edited_at: new Date().toISOString() } : x))
        );
      } catch (e) {
        setNote(e instanceof Error ? e.message : 'Could not edit the message.');
      }
      return;
    }

    setInput('');
    setNote('');
    const replyingTo = replyTo;
    setReplyTo(null);
    const optimistic = optimisticMessage({
      content: text,
      reply_to_id: replyingTo?.id ?? null,
      reply_preview: replyingTo ? (replyingTo.content ?? 'Media') : null,
    });
    setMessages((prev) => [optimistic, ...prev]);
    try {
      const sent = await sendMessage(convId, text, replyingTo?.id);
      settleMessage(optimistic.id, sent);
      markRead(convId, sent.id).catch(() => {});
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setNote(e instanceof Error ? e.message : 'Message failed to send.');
    }
  }

  async function sendMedia(media: { url: string; type: 'image' | 'voice'; caption?: string }) {
    const replyingTo = replyTo;
    setReplyTo(null);
    const optimistic = optimisticMessage({
      content: media.caption ?? null,
      media_url: null,
      media_storage_path: media.url,
      media_type: media.type,
      reply_to_id: replyingTo?.id ?? null,
      reply_preview: replyingTo ? (replyingTo.content ?? 'Media') : null,
    });
    setMessages((prev) => [optimistic, ...prev]);
    try {
      const sent = await sendMediaMessage(convId, { ...media, replyToId: replyingTo?.id });
      settleMessage(optimistic.id, sent);
      markRead(convId, sent.id).catch(() => {});
      try {
        const displayUrl = await resolveChatMediaUrl(media.url);
        setMessages((prev) => prev.map((message) => message.id === sent.id
          ? { ...message, media_url: displayUrl, media_storage_path: media.url }
          : message));
      } catch {
        setNote('The message was sent, but its attachment could not be opened.');
      }
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      await deletePrivateChatMedia(media.url).catch(() => {});
      setNote(e instanceof Error ? e.message : 'Could not send the media.');
    }
  }

  async function handlePickImage(source: 'library' | 'camera') {
    setNote('');
    setBusyMedia(true);
    try {
      const image = await pickImage(source);
      if (!image) return; // user cancelled
      const url = await uploadChatImage(convId, meId, image);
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
      const url = await uploadVoiceNote(convId, meId, uri, ext);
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

  // Group meta (role, pins, announcements) — cheap, one call.
  useEffect(() => {
    const t = setTimeout(() => {
      getConversationMeta(convId)
        .then(setGMeta)
        .catch(() => {});
    }, 0);
    return () => clearTimeout(t);
  }, [convId]);

  const canModerate =
    gMeta?.type === 'group' && (gMeta?.myRole === 'owner' || gMeta?.myRole === 'admin');
  const announcementsLocked =
    gMeta?.type === 'group' && gMeta?.announcementsOnly && gMeta?.myRole !== 'owner' && gMeta?.myRole !== 'admin';

  async function handlePin(m: MessageRow) {
    const unpin = gMeta?.pinnedMessageId === m.id;
    setActionMsg(null);
    try {
      await pinMessage(convId, unpin ? null : m.id);
      setGMeta(await getConversationMeta(convId));
      setNote(unpin ? 'Unpinned.' : 'Pinned to the top of the chat 📌');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not update pin.');
    }
  }

  function scrollToMessage(id: string) {
    const index = messages.findIndex((m) => m.id === id);
    if (index < 0) return;
    try {
      listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
    } catch {
      /* off-screen or not measured — ignore */
    }
  }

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

  async function copyMessage(m: MessageRow) {
    if (!m.content) {
      setNote('Nothing to copy there.');
      return;
    }
    await Clipboard.setStringAsync(m.content);
    setNote('Copied ✓');
    setTimeout(() => setNote(''), 1500);
  }

  async function openForward(m: MessageRow) {
    setForwardMsg(m);
    setForwardLoading(true);
    setForwardList([]);
    try {
      const convs = await listConversations();
      setForwardList(convs.filter((c) => c.conversation_id !== convId));
    } catch {
      setNote('Could not load your chats.');
    } finally {
      setForwardLoading(false);
    }
  }

  async function doForward(target: ConversationRow) {
    if (!forwardMsg) return;
    const label = target.other_full_name ?? target.title ?? 'chat';
    try {
      await forwardMessage(forwardMsg, target.conversation_id);
      setForwardMsg(null);
      setNote(`Forwarded to ${label} ✓`);
      setTimeout(() => setNote(''), 2000);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not forward.');
    }
  }

  async function applyReaction(m: MessageRow, emoji: string) {
    if (!meId) return;
    const already = (m.reactions ?? []).some((r) => r.emoji === emoji && r.user_id === meId);
    setMessages((prev) =>
      prev.map((x) => {
        if (x.id !== m.id) return x;
        const rest = (x.reactions ?? []).filter((r) => !(r.emoji === emoji && r.user_id === meId));
        return { ...x, reactions: already ? rest : [...rest, { emoji, user_id: meId }] };
      })
    );
    try {
      await toggleReaction(m.id, emoji, already);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not save the reaction.');
    }
  }

  const renderItem = ({ item, index }: { item: MessageRow; index: number }) => {
    const mine = item.sender_id === meId;
    const prev = messages[index + 1]; // older (list is inverted)
    const newDay = !prev || formatDay(prev.created_at) !== formatDay(item.created_at);
    const seen = !!otherReadAt && new Date(item.created_at) <= new Date(otherReadAt);
    const pills = summarizeReactions(item.reactions ?? [], meId);
    return (
      <View testID="message-item">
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
            <Pressable onLongPress={() => setActionMsg(item)}>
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
            <Pressable
              onLongPress={() => setActionMsg(item)}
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
            </Pressable>
          )}

          {/* Reaction pills */}
          {!item.deleted_at && pills.length > 0 ? (
            <View
              style={{
                flexDirection: 'row',
                gap: 4,
                marginTop: 4,
                alignSelf: mine ? 'flex-end' : 'flex-start',
              }}>
              {pills.map((g) => (
                <Pressable
                  key={g.emoji}
                  onPress={() => applyReaction(item, g.emoji)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 3,
                    borderRadius: 999,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    backgroundColor: g.mine ? 'rgba(8,107,250,0.16)' : colors.inputBg,
                    borderWidth: 1,
                    borderColor: g.mine ? colors.primary : colors.border,
                  }}>
                  <AppText variant="tiny">{g.emoji}</AppText>
                  {g.count > 1 ? (
                    <AppText variant="tiny" tone="secondary">
                      {g.count}
                    </AppText>
                  ) : null}
                </Pressable>
              ))}
            </View>
          ) : null}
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
          <Pressable
            style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: spacing.md }}
            onPress={() =>
              router.push({
                pathname: '/(main)/chat-info',
                params: {
                  id: convId,
                  name,
                  avatar: avatar ?? '',
                  type: otherId ? 'private' : 'group',
                  otherId: otherId ?? '',
                },
              })
            }>
            <Avatar initials={name.slice(0, 2).toUpperCase()} color={colors.primary} uri={avatar} size={40} online={online} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyBold" numberOfLines={1}>
                {name}
              </AppText>
              <AppText variant="tiny" tone={typingName ? 'primary' : 'secondary'}>
                {typingName ? `${typingName.split(' ')[0]} is typing…` : online ? 'online' : ''}
              </AppText>
            </View>
          </Pressable>
          {otherId ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Pressable testID="start-voice-call" accessibilityLabel="Start voice call" disabled={callStarting} hitSlop={8} onPress={() => void beginCall('voice')}>
                <Ionicons name="call-outline" size={20} color={callStarting ? colors.textSecondary : colors.primary} />
              </Pressable>
              <Pressable testID="start-video-call" accessibilityLabel="Start video call" disabled={callStarting} hitSlop={8} onPress={() => void beginCall('video')}>
                <Ionicons name="videocam-outline" size={22} color={callStarting ? colors.textSecondary : colors.primary} />
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* Pinned message banner (tap to jump) */}
        {gMeta?.type === 'group' && gMeta.pinnedMessageId ? (
          <Pressable
            onPress={() => scrollToMessage(gMeta.pinnedMessageId ?? '')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              marginHorizontal: spacing.lg,
              marginBottom: spacing.sm,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
              backgroundColor: colors.inputBg,
              borderRadius: radii.md,
              borderLeftWidth: 3,
              borderLeftColor: colors.primary,
            }}>
            <Ionicons name="pin" size={14} color={colors.primary} />
            <AppText variant="tiny" numberOfLines={1} style={{ flex: 1 }}>
              {gMeta.pinnedContent ?? 'Pinned message'}
            </AppText>
          </Pressable>
        ) : null}

        {/* Messages */}
        <FlatList
          ref={listRef}
          data={messages}
          inverted
          keyExtractor={(m) => m.id}
          renderItem={renderItem}
          onScrollToIndexFailed={() => {}}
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
            <PulseView>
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
            </PulseView>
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

        {/* Input area */}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {/* Reply / edit strip */}
          {replyTo || editing ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
                borderTopWidth: 1,
                borderTopColor: colors.border,
                backgroundColor: colors.surface,
              }}>
              <Ionicons name={editing ? 'pencil' : 'arrow-undo'} size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <AppText variant="tiny" tone="primary" style={{ fontWeight: '700' }}>
                  {editing ? 'Edit message' : `Reply to ${(replyTo?.sender_name || 'message').split(' ')[0]}`}
                </AppText>
                <AppText variant="tiny" tone="secondary" numberOfLines={1}>
                  {(editing ?? replyTo)?.content ??
                    ((editing ?? replyTo)?.media_type === 'image' ? '📷 Photo' : '🎤 Voice message')}
                </AppText>
              </View>
              <Pressable
                hitSlop={8}
                onPress={() => {
                  setEditing(null);
                  setReplyTo(null);
                  setInput('');
                }}>
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>
          ) : null}

          {announcementsLocked ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.lg,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}>
              <Ionicons name="megaphone-outline" size={16} color={colors.textSecondary} />
              <AppText variant="tiny" tone="secondary">
                Announcements mode — only owners and admins can send messages.
              </AppText>
            </View>
          ) : recording ? (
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
                  placeholder={editing ? 'Edit your message…' : 'Message…'}
                  placeholderTextColor={colors.textSecondary}
                  value={input}
                  onChangeText={(t) => {
                    setInput(t);
                    if (!editing) broadcastTyping();
                  }}
                  style={{ flex: 1, color: colors.text, fontSize: 15, paddingVertical: spacing.md }}
                  multiline
                  testID="composer-input"
                  onKeyPress={(e) => {
                    // Enter sends (Shift+Enter = newline) — matches web chat UX.
                    const ke = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                    if (ke.key === 'Enter' && !ke.shiftKey) {
                      e.preventDefault?.();
                      if (input.trim()) handleSend();
                    }
                  }}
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
                testID="send-btn"
                style={{ opacity: input.trim() ? 1 : 0.45, borderRadius: 22, overflow: 'hidden' }}>
                <LinearGradient
                  colors={[...gradient.brand]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={editing ? 'checkmark' : 'arrow-up'} size={20} color="#FFFFFF" />
                </LinearGradient>
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Message actions sheet */}
      <Modal visible={!!actionMsg} transparent animationType="fade" onRequestClose={() => setActionMsg(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}
          onPress={() => setActionMsg(null)}>
          <Pressable onPress={() => {}}>
            <View
              testID="action-sheet"
              style={{
                backgroundColor: colors.surface,
                borderTopLeftRadius: radii.xl,
                borderTopRightRadius: radii.xl,
                padding: spacing.xl,
                paddingBottom: spacing.xxxl,
              }}>
              {/* Quick reactions (the one and only react UI) */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.lg, paddingHorizontal: spacing.sm }}>
                {QUICK_REACTIONS.map((e) => (
                  <Pressable
                    key={e}
                    onPress={() => {
                      if (actionMsg && !actionMsg.deleted_at) applyReaction(actionMsg, e);
                      setActionMsg(null);
                    }}>
                    <AppText variant="title">{e}</AppText>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => {
                    if (actionMsg) setPickerFor(actionMsg.id);
                    setActionMsg(null);
                  }}>
                  <AppText variant="title" tone="secondary">
                    ＋
                  </AppText>
                </Pressable>
              </View>

              {/* Actions */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
                {!actionMsg?.deleted_at ? (
                  <ActionChip
                    icon="arrow-undo"
                    label="Reply"
                    onPress={() => {
                      if (actionMsg) setReplyTo(actionMsg);
                      setActionMsg(null);
                    }}
                  />
                ) : null}
                <ActionChip
                  icon="copy-outline"
                  label="Copy"
                  onPress={() => {
                    if (actionMsg) copyMessage(actionMsg);
                    setActionMsg(null);
                  }}
                />
                {!actionMsg?.deleted_at ? (
                  <ActionChip
                    icon="arrow-redo"
                    label="Forward"
                    onPress={() => {
                      if (actionMsg) openForward(actionMsg);
                      setActionMsg(null);
                    }}
                  />
                ) : null}
                {actionMsg?.sender_id === meId && actionMsg?.content && !actionMsg.deleted_at ? (
                  <ActionChip
                    icon="pencil"
                    label="Edit"
                    onPress={() => {
                      if (actionMsg) {
                        setEditing(actionMsg);
                        setInput(actionMsg.content ?? '');
                      }
                      setActionMsg(null);
                    }}
                  />
                ) : null}
                {canModerate && actionMsg && !actionMsg.deleted_at ? (
                  <ActionChip
                    icon="pin-outline"
                    label={gMeta?.pinnedMessageId === actionMsg.id ? 'Unpin' : 'Pin'}
                    onPress={() => {
                      if (actionMsg) handlePin(actionMsg);
                    }}
                  />
                ) : null}
                {(actionMsg?.sender_id === meId || canModerate) && !actionMsg?.deleted_at ? (
                  <ActionChip
                    icon="trash-outline"
                    label="Delete"
                    danger
                    onPress={() => {
                      if (actionMsg) handleDelete(actionMsg);
                      setActionMsg(null);
                    }}
                  />
                ) : null}
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Full reaction picker */}
      <Modal visible={!!pickerFor} transparent animationType="fade" onRequestClose={() => setPickerFor(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}
          onPress={() => setPickerFor(null)}>
          <Pressable onPress={() => {}}>
            <View
              style={{
                width: 320,
                backgroundColor: colors.surface,
                borderRadius: radii.xl,
                borderWidth: 1,
                borderColor: colors.border,
                padding: spacing.lg,
              }}>
              <AppText variant="caption" tone="secondary" style={{ textAlign: 'center', marginBottom: spacing.md }}>
                Pick a reaction
              </AppText>
              <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginBottom: spacing.sm }}>
                {EMOJI_GROUPS.map((g, i) => (
                  <Pressable key={g.label} onPress={() => setEmojiCat(i)} hitSlop={6}>
                    <AppText variant="body" style={{ opacity: emojiCat === i ? 1 : 0.4 }}>
                      {g.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              <ScrollView style={{ maxHeight: 250 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {EMOJI_GROUPS[emojiCat].emojis.map((e) => (
                  <Pressable
                    key={e}
                    onPress={() => {
                      const target = messages.find((x) => x.id === pickerFor);
                      if (target) applyReaction(target, e);
                      setPickerFor(null);
                    }}
                    style={{ width: '12.5%', alignItems: 'center', paddingVertical: spacing.sm }}>
                    <AppText variant="title">{e}</AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Forward picker */}
      <Modal visible={!!forwardMsg} transparent animationType="fade" onRequestClose={() => setForwardMsg(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}
          onPress={() => setForwardMsg(null)}>
          <Pressable onPress={() => {}}>
            <View
              style={{
                width: 320,
                maxHeight: 460,
                backgroundColor: colors.surface,
                borderRadius: radii.xl,
                borderWidth: 1,
                borderColor: colors.border,
                padding: spacing.lg,
              }}>
              <AppText variant="bodyBold" style={{ textAlign: 'center', marginBottom: spacing.md }}>
                Forward to…
              </AppText>
              {forwardLoading ? (
                <AppText variant="caption" tone="secondary" style={{ textAlign: 'center', paddingVertical: spacing.xl }}>
                  Loading chats…
                </AppText>
              ) : (
                <ScrollView style={{ maxHeight: 360 }}>
                  {forwardList.length === 0 ? (
                    <AppText variant="caption" tone="secondary" style={{ textAlign: 'center', paddingVertical: spacing.xl }}>
                      No other chats yet.
                    </AppText>
                  ) : (
                    forwardList.map((c) => {
                      const label = c.other_full_name ?? c.title ?? 'Chat';
                      return (
                        <Pressable
                          key={c.conversation_id}
                          onPress={() => doForward(c)}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
                          <Avatar
                            initials={initialsOf(label)}
                            color={colorForId(c.other_id ?? c.conversation_id)}
                            uri={c.other_avatar ?? c.avatar_url}
                            size={42}
                          />
                          <View style={{ flex: 1 }}>
                            <AppText variant="caption">{label}</AppText>
                            <AppText variant="tiny" tone="secondary" numberOfLines={1}>
                              {c.last_message ?? (c.type === 'group' ? 'Group' : 'Chat')}
                            </AppText>
                          </View>
                          <Ionicons name="arrow-redo" size={18} color={colors.primary} />
                        </Pressable>
                      );
                    })
                  )}
                </ScrollView>
              )}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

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
