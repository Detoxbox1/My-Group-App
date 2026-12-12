/**
 * Story viewer (mockup A3) — [id] = author id.
 * Segmented progress (5 s per story), tap left/right to move, centered text
 * layer, voice pill playback, reply bar for viewers, viewer count + list for
 * the author. Views are marked via story_views (idempotent).
 */
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentType, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, Platform, Pressable, TextInput, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { VideoSurface } from '@/components/media/video-surface';
import { gradient, spacing } from '@/theme';

import { type StoryRow, fetchStories, userId } from '@/lib/feed';
import { sendMessage, startPrivateChat } from '@/lib/chat';
import { deleteStory, getStoryViewers, markStoryViewed, storyAgeLabel, type StoryViewerRow } from '@/lib/stories';

const SEGMENT_SECONDS = 5;

/** Web playback: a plain audio element behind the pill. */
function VoicePlayPillWeb({ uri }: { uri: string }) {
  const AudioTag = 'audio' as unknown as ComponentType<{ ref?: unknown; src?: string; style?: unknown }>;
  const ref = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  return (
    <>
      <AudioTag ref={ref} src={uri} style={{ display: 'none' }} />
      <Pressable
        testID="story-voice-play"
        onPress={() => {
          const el = ref.current;
          if (!el) return;
          if (playing) {
            el.pause();
            setPlaying(false);
          } else {
            el.play().catch(() => {});
            setPlaying(true);
            el.onended = () => setPlaying(false);
          }
        }}
        style={{
          width: 38,
          height: 38,
          borderRadius: 19,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <LinearGradient colors={gradient.brand} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={playing ? 'pause' : 'play'} size={16} color="#fff" />
        </LinearGradient>
      </Pressable>
    </>
  );
}

/** Native playback uses expo-audio. */
function VoicePlayPillNative({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri);
  const [playing, setPlaying] = useState(false);
  return (
    <Pressable
      testID="story-voice-play"
      onPress={() => {
        if (playing) {
          player.pause();
          setPlaying(false);
        } else {
          player.play();
          setPlaying(true);
        }
      }}
      style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }}>
      <LinearGradient colors={gradient.brand} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={playing ? 'pause' : 'play'} size={16} color="#fff" />
      </LinearGradient>
    </Pressable>
  );
}

function VoicePlayPill({ uri }: { uri: string }) {
  if (Platform.OS === 'web') return <VoicePlayPillWeb uri={uri} />;
  return <VoicePlayPillNative uri={uri} />;
}

export default function StoryViewerScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const authorId = String(params.id ?? '');

  const [stories, setStories] = useState<StoryRow[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [reply, setReply] = useState('');
  const [note, setNote] = useState('');
  const [busyReply, setBusyReply] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [viewers, setViewers] = useState<StoryViewerRow[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetchStories()
      .then((all) => {
        if (!alive) return;
        const mine = all.filter((s) => s.author_id === authorId).sort((a, b) => a.created_at.localeCompare(b.created_at));
        setStories(mine);
        if (mine.length === 0) setIdx(0);
      })
      .catch(() => alive && setStories([]));
    return () => {
      alive = false;
    };
  }, [authorId]);

  const current = stories && stories.length > 0 ? stories[Math.min(idx, stories.length - 1)] : null;
  const isSelf = !!current?.is_self;

  // mark viewed (skip own stories)
  useEffect(() => {
    if (current && !current.is_self) markStoryViewed(current.id).catch(() => {});
  }, [current]);

  // auto-advance
  useEffect(() => {
    if (!current || viewersOpen || current.media_type === 'video') return;
    const t0 = Date.now();
    const t = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / (SEGMENT_SECONDS * 1000));
      setProgress(p);
      if (p >= 1) {
        clearInterval(t);
        setIdx((i) => {
          if (!stories || i + 1 >= stories.length) {
            router.back();
            return i;
          }
          return i + 1;
        });
      }
    }, 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, viewersOpen]);

  const timeLabel = useMemo(() => (current ? `${storyAgeLabel(current.created_at)} · 24h story` : ''), [current]);

  function advanceStory() {
    setProgress(0);
    setIdx((i) => {
      if (!stories || i + 1 >= stories.length) {
        router.back();
        return i;
      }
      return i + 1;
    });
  }

  async function handleReply() {
    const text = reply.trim();
    if (!text || busyReply || !current) return;
    setBusyReply(true);
    setNote('');
    try {
      const me = await userId();
      if (!me) throw new Error('Not signed in.');
      const convId = await startPrivateChat(current.author_id);
      await sendMessage(convId, text);
      setReply('');
      setNote('Reply sent');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not send that reply.');
    } finally {
      setBusyReply(false);
    }
  }

  async function handleHeart() {
    if (!current || busyReply) return;
    setBusyReply(true);
    setNote('');
    try {
      const convId = await startPrivateChat(current.author_id);
      await sendMessage(convId, '❤️');
      setNote('Sent ❤️');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not send that.');
    } finally {
      setBusyReply(false);
    }
  }

  async function handleDelete() {
    if (!current || !isSelf) return;
    setNote('');
    try {
      await deleteStory(current.id);
      const rest = (stories ?? []).filter((s) => s.id !== current.id);
      setStories(rest);
      if (rest.length === 0) router.back();
      else setIdx((i) => Math.min(i, rest.length - 1));
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not delete that story.');
    }
  }

  async function openViewers() {
    if (!current) return;
    setViewersOpen(true);
    setViewers(null);
    try {
      setViewers(await getStoryViewers(current.id));
    } catch {
      setViewers([]);
    }
  }

  if (stories === null) {
    return (
      <LinearGradient colors={['#0B1B3A', '#07132B']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <AppText tone="secondary">Loading story…</AppText>
      </LinearGradient>
    );
  }

  if (!current) {
    return (
      <LinearGradient colors={['#0B1B3A', '#07132B']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
        <AppText style={{ color: '#fff' }}>This story is unavailable.</AppText>
        <Pressable onPress={() => router.back()} testID="story-unavailable-back">
          <AppText tone="secondary">Go back</AppText>
        </Pressable>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#12244E', '#07132B']} style={{ flex: 1 }}>
      {current.media_url && current.media_type === 'video' ? (
        <View style={{ position: 'absolute', width: '100%', height: '100%' }} testID="story-video-stage">
          <VideoSurface
            uri={current.media_url}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            autoPlay
            muted
            paused={viewersOpen}
            onProgress={(time, duration) => setProgress(duration > 0 ? Math.min(1, time / duration) : 0)}
            onEnd={advanceStory}
            testID="story-video-player"
          />
        </View>
      ) : current.media_url ? (
        <Image source={{ uri: current.media_url }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
      ) : null}

      {/* progress segments */}
      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 10, paddingTop: 12 }}>
        {(stories ?? []).map((s, i) => (
          <View key={s.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' }}>
            <View
              style={{
                width: `${i < idx ? 100 : i === idx ? progress * 100 : 0}%`,
                height: '100%',
                backgroundColor: '#fff',
              }}
            />
          </View>
        ))}
      </View>

      {/* header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12 }}>
        <Avatar initials="" color="#2ED573" uri={current.avatar_url} size={32} />
        <View style={{ flex: 1 }}>
          <AppText style={{ color: '#fff', fontWeight: '700' }}>{current.full_name}</AppText>
          <AppText style={{ color: '#B9C7E2', fontSize: 11.5 }}>{timeLabel}</AppText>
        </View>
        {isSelf ? (
          <Pressable onPress={handleDelete} testID="story-delete" style={{ marginRight: 6 }}>
            <Ionicons name="trash" size={20} color="#B9C7E2" />
          </Pressable>
        ) : null}
        <Pressable onPress={() => router.back()} testID="story-close">
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>
      </View>

      {/* Photo/text stories use tap zones; video stories keep native playback controls reachable. */}
      {current.media_type !== 'video' ? (
        <>
          <Pressable
            testID="story-prev"
            onPress={() => { setProgress(0); setIdx((i) => Math.max(0, i - 1)); }}
            style={{ position: 'absolute', left: 0, top: 70, bottom: 90, width: '30%' }}
          />
          <Pressable
            testID="story-next"
            onPress={() => {
              if (!stories || idx + 1 >= stories.length) router.back();
              else { setProgress(0); setIdx((i) => i + 1); }
            }}
            style={{ position: 'absolute', right: 0, top: 70, bottom: 90, width: '70%' }}
          />
        </>
      ) : null}

      {/* text layer */}
      {current.content ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 }}>
          <View
            style={{ backgroundColor: 'rgba(7,19,43,0.5)', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12 }}
            testID="story-text">
            <AppText style={{ color: '#fff', fontSize: 16, fontWeight: '800', lineHeight: 23, textAlign: 'center' }}>{current.content}</AppText>
            {current.voice_url ? (
              <AppText style={{ color: '#CFE0FF', fontSize: 11, fontWeight: '500', textAlign: 'center', marginTop: 4 }}>
                tap ▶ for voice
              </AppText>
            ) : null}
          </View>
        </View>
      ) : (
        <View style={{ flex: 1 }} />
      )}

      {/* footer */}
      {isSelf ? (
        <Pressable onPress={openViewers} testID="story-viewers" style={{ alignItems: 'center', paddingBottom: 12 }}>
          <AppText style={{ color: '#B9C7E2', fontSize: 12 }}>
            {`👁 ${current.view_count ?? 0} viewers · only you can see this`}
          </AppText>
        </Pressable>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12 }}>
          <TextInput
            value={reply}
            onChangeText={setReply}
            placeholder="Send message…"
            placeholderTextColor="#B9C7E2"
            style={{
              flex: 1,
              color: '#fff',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.22)',
              borderRadius: 999,
              paddingVertical: 10,
              paddingHorizontal: 16,
            }}
            testID="story-reply-input"
            onSubmitEditing={handleReply}
            returnKeyType="send"
          />
          <Pressable onPress={handleReply} testID="story-reply-send" style={{ opacity: busyReply ? 0.5 : 1 }}>
            <Ionicons name="send" size={20} color="#8FA3C8" />
          </Pressable>
          <Pressable onPress={handleHeart} testID="story-heart" style={{ opacity: busyReply ? 0.5 : 1 }}>
            <Ionicons name="heart" size={20} color="#8FA3C8" />
          </Pressable>
          {current.voice_url ? <VoicePlayPill uri={current.voice_url} /> : null}
        </View>
      )}
      {isSelf && current.voice_url ? (
        <View style={{ alignItems: 'center', paddingBottom: 12 }}>
          <VoicePlayPill uri={current.voice_url} />
        </View>
      ) : null}
      {note ? (
        <AppText center style={{ color: '#B9C7E2', fontSize: 11, paddingBottom: 8 }}>
          {note}
        </AppText>
      ) : null}

      {/* viewer list (author only) */}
      <Modal visible={viewersOpen} transparent animationType="slide" onRequestClose={() => setViewersOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(7,19,43,0.7)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: '#0A1B38', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: spacing.lg, maxHeight: '60%' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>Viewers</AppText>
              <Pressable onPress={() => setViewersOpen(false)} testID="story-viewers-close">
                <Ionicons name="close" size={22} color="#B9C7E2" />
              </Pressable>
            </View>
            <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
              {viewers === null ? (
                <AppText style={{ color: '#B9C7E2' }}>Loading…</AppText>
              ) : viewers.length === 0 ? (
                <AppText style={{ color: '#B9C7E2' }}>No viewers yet.</AppText>
              ) : (
                viewers.map((v) => (
                  <View key={v.viewer_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} testID="story-viewer-row">
                    <Avatar initials="" color="#3A6FF8" uri={v.profiles?.avatar_url ?? null} size={36} />
                    <View style={{ flex: 1 }}>
                      <AppText style={{ color: '#fff', fontWeight: '600' }}>{v.profiles?.full_name ?? 'Someone'}</AppText>
                      <AppText style={{ color: '#B9C7E2', fontSize: 11.5 }}>{`@${v.profiles?.username ?? ''}`}</AppText>
                    </View>
                  </View>
                ))
              )}
            </View>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}
