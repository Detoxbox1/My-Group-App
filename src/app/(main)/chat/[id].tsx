import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import {
  deleteMessage,
  fetchMessages,
  formatDay,
  formatTime,
  isOnline,
  markRead,
  sendMessage,
  type MessageRow,
} from '@/lib/chat';
import { getSupabase as getSupabaseRaw } from '@/lib/supabase';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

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
  const lastTypingSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  async function handleSend() {
    const text = input.trim();
    if (!text) return;
    setInput('');
    setNote('');
    const tempId = `temp-${Date.now()}`;
    const optimistic: MessageRow = {
      id: tempId,
      sender_id: meId,
      sender_name: 'Me',
      sender_avatar: null,
      content: text,
      media_url: null,
      media_type: null,
      reply_to_id: null,
      reply_preview: null,
      created_at: new Date().toISOString(),
      edited_at: null,
      deleted_at: null,
      other_read_at: null,
    };
    setMessages((prev) => [optimistic, ...prev]);
    try {
      const sent = await sendMessage(convId, text);
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, id: sent.id, created_at: sent.created_at } : m))
      );
      markRead(convId, sent.id).catch(() => {});
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setNote(e instanceof Error ? e.message : 'Message failed to send.');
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
                    <AppText variant="body" style={{ color: '#FFFFFF' }}>
                      {item.content}
                    </AppText>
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
                  <AppText variant="body">{item.content}</AppText>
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
          <Pressable hitSlop={8} onPress={() => setNote('Voice & video calls arrive later — stay tuned!')}>
            <Ionicons name="call-outline" size={20} color={colors.textSecondary} />
          </Pressable>
          <Pressable hitSlop={8} onPress={() => setNote('Voice & video calls arrive later — stay tuned!')}>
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

        {/* Input bar */}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
            <Pressable hitSlop={6} onPress={() => setNote('Emoji picker arrives with rich messages (4B).')}>
              <Ionicons name="happy-outline" size={22} color={colors.textSecondary} />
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
            <Pressable hitSlop={6} onPress={() => setNote('Photo & video sharing arrives in 4C.')}>
              <Ionicons name="camera-outline" size={22} color={colors.textSecondary} />
            </Pressable>
            <Pressable hitSlop={6} onPress={() => setNote('Voice messages arrive in 4C.')}>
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
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
