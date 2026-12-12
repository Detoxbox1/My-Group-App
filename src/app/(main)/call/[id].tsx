/** 1:1 WebRTC call surface (mockups D1–D3). */
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { CallVideo } from '@/components/calls/CallVideo';
import { CallAudio } from '@/components/calls/CallAudio';
import { AppText } from '@/components/ui/text';
import { getProfileCard } from '@/lib/friends';
import { type CallSession, type CallSignal, expireCall, finishCall, getCall, getCallSignals, respondToCall, sendCallSignal, subscribeCall } from '@/lib/calls';
import { beginCallAudio, endCallAudio, setCallSpeaker } from '@/lib/call-audio';
import { flipCallCamera } from '@/lib/call-camera';
import { createPeerConnection, getCallMedia, type CandidateLike, type MediaStreamLike, type PeerConnectionLike, type SessionDescriptionLike } from '@/lib/webrtc';
import { getSupabase } from '@/lib/supabase';
import { colorForId, initialsOf } from '@/lib/profiles';
import { spacing } from '@/theme';

function formatDuration(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function CallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [call, setCall] = useState<CallSession | null>(null);
  const [person, setPerson] = useState<{ id: string; name: string; avatar: string | null } | null>(null);
  const [meId, setMeId] = useState('');
  const [local, setLocal] = useState<MediaStreamLike | null>(null);
  const [remote, setRemote] = useState<MediaStreamLike | null>(null);
  const [phase, setPhase] = useState('Loading call…');
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [videoOn, setVideoOn] = useState(false);
  const [mirrored, setMirrored] = useState(true);
  const [swap, setSwap] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const pcRef = useRef<PeerConnectionLike | null>(null);
  const localRef = useRef<MediaStreamLike | null>(null);
  const remoteRef = useRef<MediaStreamLike | null>(null);
  const userRef = useRef('');
  const callRef = useRef<CallSession | null>(null);
  const processed = useRef(new Set<number>());
  const lastSignalId = useRef(0);
  const queued = useRef<CallSignal[]>([]);
  const pendingIce = useRef<CandidateLike[]>([]);
  const offering = useRef(false);
  const closing = useRef(false);
  const startedAt = useRef<number | null>(null);

  const stopMedia = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    pcRef.current?.close();
    pcRef.current = null;
    localRef.current?.getTracks().forEach((t) => t.stop());
    remoteRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    remoteRef.current = null;
    setLocal(null);
    setRemote(null);
    endCallAudio();
  }, []);

  const load = useCallback(async () => {
    try {
      const [{ data: { user } }, c] = await Promise.all([getSupabase()!.auth.getUser(), getCall(id)]);
      if (!user) throw new Error('Sign in to use calls.');
      userRef.current = user.id;
      setMeId(user.id);
      setCall(c);
      callRef.current = c;
      const otherId = c.caller_id === user.id ? c.callee_id : c.caller_id;
      const profile = await getProfileCard(otherId);
      setPerson({ id: otherId, name: profile?.full_name ?? profile?.username ?? 'My Group member', avatar: profile?.avatar_url ?? null });
      if (c.status === 'ringing') setPhase(c.caller_id === user.id ? 'Calling…' : 'Incoming call…');
      if (c.status === 'accepted') setPhase('Connecting…');
      if (['declined', 'missed', 'ended', 'failed'].includes(c.status)) setPhase(c.status === 'declined' ? 'Call declined' : c.status === 'missed' ? 'Missed call' : c.status === 'failed' ? 'Call failed' : 'Call ended');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load this call.'); }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const processSignal = useCallback(async (signal: CallSignal) => {
    // Realtime's sender RLS also echoes our own inserted row; only consume peer signals.
    if (signal.sender_id === userRef.current) return;
    if (callRef.current && !['ringing', 'accepted'].includes(callRef.current.status)) return;
    if (processed.current.has(signal.id)) return;
    lastSignalId.current = Math.max(lastSignalId.current, signal.id);
    const pc = pcRef.current;
    if (!pc) { queued.current.push(signal); return; }
    processed.current.add(signal.id);
    try {
      if (signal.kind === 'offer') {
        const desc = signal.payload as unknown as SessionDescriptionLike;
        await pc.setRemoteDescription(desc);
        for (const candidate of pendingIce.current.splice(0)) await pc.addIceCandidate(candidate);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const c = callRef.current;
        if (c) await sendCallSignal(c.id, c.caller_id === userRef.current ? c.callee_id : c.caller_id, 'answer', answer as unknown as Record<string, unknown>);
      } else if (signal.kind === 'answer') {
        await pc.setRemoteDescription(signal.payload as unknown as SessionDescriptionLike);
        for (const candidate of pendingIce.current.splice(0)) await pc.addIceCandidate(candidate);
      } else if (signal.kind === 'ice') {
        const candidate = signal.payload as unknown as CandidateLike;
        if (!pc.remoteDescription) pendingIce.current.push(candidate);
        else await pc.addIceCandidate(candidate);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Call negotiation failed.'); }
  }, []);

  const preparePeer = useCallback(async (mode: 'voice' | 'video') => {
    if (pcRef.current) return pcRef.current;
    closing.current = false;
    setError('');
    setPhase('Connecting…');
    try {
      beginCallAudio(mode);
      const stream = await getCallMedia(mode);
      localRef.current = stream;
      setLocal(stream);
      setVideoOn(mode === 'video');
      const pc = createPeerConnection();
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      pc.onicecandidate = (ev) => {
        if (!ev.candidate) return;
        const c = callRef.current;
        const peerId = c ? (c.caller_id === userRef.current ? c.callee_id : c.caller_id) : '';
        if (c && ['ringing', 'accepted'].includes(c.status) && peerId) {
          void sendCallSignal(c.id, peerId, 'ice', ev.candidate as unknown as Record<string, unknown>).catch(() => {});
        }
      };
      pc.ontrack = (ev) => {
        const s = ev.streams?.[0];
        if (s) { remoteRef.current = s; setRemote(s); }
      };
      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          startedAt.current = Date.now();
          setPhase('Connected');
        } else if (state === 'connecting') setPhase('Connecting…');
        else if (state === 'failed') { setPhase('Call failed'); setError('Could not establish a peer connection. Check network access or TURN configuration.'); }
        else if (state === 'disconnected') setPhase('Reconnecting…');
      };
      const backlog = queued.current.splice(0);
      for (const signal of backlog) await processSignal(signal);
      // Realtime can briefly miss an INSERT while the channel joins; catch up from RLS-safe inbox.
      const initial = await getCallSignals(id, 0).catch(() => []);
      for (const signal of initial) await processSignal(signal);
      return pc;
    } catch (e) {
      endCallAudio();
      setPhase('Call unavailable');
      setError(e instanceof Error ? e.message : 'Could not access microphone/camera.');
      throw e;
    }
  }, [id, processSignal]);

  const makeOffer = useCallback(async (mode: 'voice' | 'video') => {
    if (offering.current) return;
    offering.current = true;
    try {
      const pc = await preparePeer(mode);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const c = callRef.current;
      if (!c) throw new Error('Call session expired.');
      await sendCallSignal(c.id, c.caller_id === userRef.current ? c.callee_id : c.caller_id, 'offer', offer as unknown as Record<string, unknown>);
      setPhase('Ringing…');
    } finally { offering.current = false; }
  }, [preparePeer]);

  useEffect(() => {
    if (!id) return;
    return subscribeCall(id, (next) => {
      callRef.current = next;
      setCall(next);
      if (next.status === 'accepted') {
        setPhase('Connecting…');
        if (next.caller_id === userRef.current) void makeOffer(next.mode).catch(() => {});
        else if (pcRef.current) setPhase('Connecting…');
      } else if (next.status === 'declined') setPhase('Call declined');
      else if (next.status === 'missed') setPhase('Missed call');
      else if (next.status === 'ended') setPhase('Call ended');
      else if (next.status === 'failed') setPhase('Call failed');
    }, (signal) => { void processSignal(signal); });
  }, [id, makeOffer, processSignal]);

  // Catch up if a Realtime INSERT is missed during reconnect/initial subscription.
  useEffect(() => {
    if (!call || call.status !== 'accepted' || !local) return;
    let live = true;
    const poll = async () => {
      const signals = await getCallSignals(id, lastSignalId.current).catch(() => []);
      for (const signal of signals) {
        if (!live) return;
        await processSignal(signal);
      }
    };
    void poll();
    const timer = setInterval(() => { void poll(); }, 1500);
    return () => { live = false; clearInterval(timer); };
  }, [id, call, local, processSignal]);

  // Outgoing call: prepare media only after the callee accepts. Incoming waits until acceptance.
  const accept = async () => {
    try {
      const c = await respondToCall(id, 'accept');
      callRef.current = c;
      setCall(c);
      setPhase('Connecting…');
      await preparePeer(c.mode);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not answer call.'); }
  };

  const decline = async () => {
    try {
      const declined = await respondToCall(id, 'decline');
      callRef.current = declined;
      setCall(declined);
      setPhase('Call declined');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not decline.'); }
  };

  const end = async () => {
    try {
      const ended = await finishCall(id);
      callRef.current = ended;
      setCall(ended);
    } catch { /* local teardown still runs */ }
    stopMedia();
    setPhase('Call ended');
  };

  useEffect(() => {
    if (!call || call.status !== 'ringing') return;
    const remaining = Math.max(0, 35000 - (Date.now() - new Date(call.created_at).getTime()));
    const t = setTimeout(() => { void expireCall(call.id).catch(() => {}); }, remaining);
    return () => clearTimeout(t);
  }, [call]);

  useEffect(() => {
    if (!call || call.status !== 'accepted' || phase === 'Connected') return;
    const since = call.accepted_at ? new Date(call.accepted_at).getTime() : Date.now();
    const remaining = Math.max(0, 30000 - (Date.now() - since));
    const t = setTimeout(() => { void finishCall(call.id, true).catch(() => {}); }, remaining);
    return () => clearTimeout(t);
  }, [call, phase]);

  useEffect(() => {
    const t = setInterval(() => {
      const start = startedAt.current;
      if (start) setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // A terminal status is broadcast to both parties; tear down media and dismiss both call surfaces.
  useEffect(() => {
    if (!call || !['declined', 'missed', 'ended', 'failed'].includes(call.status)) return;
    stopMedia();
    const t = setTimeout(() => router.canGoBack() ? router.back() : router.replace('/calls'), 850);
    return () => clearTimeout(t);
  }, [call, stopMedia]);

  useEffect(() => () => stopMedia(), [stopMedia]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localRef.current?.getAudioTracks().forEach((t) => { t.enabled = !next; });
  };

  const toggleSpeaker = () => {
    const next = !speaker;
    setSpeaker(next);
    setCallSpeaker(next);
  };

  const toggleVideo = async () => {
    const stream = localRef.current;
    const track = stream?.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setVideoOn(track.enabled);
      return;
    }
    try {
      const camera = await getCallMedia('video');
      const cameraTrack = camera.getVideoTracks()[0];
      camera.getAudioTracks().forEach((t) => t.stop());
      if (!cameraTrack || !stream || !pcRef.current) return;
      stream.addTrack(cameraTrack);
      pcRef.current.addTrack(cameraTrack, stream);
      setLocal(stream);
      setVideoOn(true);
      const offer = await pcRef.current.createOffer();
      await pcRef.current.setLocalDescription(offer);
      const c = callRef.current;
      if (c) await sendCallSignal(c.id, c.caller_id === userRef.current ? c.callee_id : c.caller_id, 'offer', offer as unknown as Record<string, unknown>);
    } catch (e) { setError(e instanceof Error ? e.message : 'Camera unavailable.'); }
  };

  const flipCamera = async () => {
    const track = localRef.current?.getVideoTracks()[0];
    if (!track) return;
    try { await flipCallCamera(track, !mirrored); } catch { /* platform camera may not support dynamic switch */ }
    setMirrored((v) => !v);
  };

  const incoming = !!call && call.callee_id === meId && call.status === 'ringing';
  const active = !!call && call.status === 'accepted';
  const isVideo = call?.mode === 'video' || videoOn;
  const primaryName = person?.name ?? 'My Group member';

  return (
    <View style={{ flex: 1, backgroundColor: '#07132B', justifyContent: 'center' }}>
      {active ? <CallAudio stream={remote} /> : null}
      {isVideo && active ? (
        <CallVideo remote={remote} local={local} localOnTop={swap} mirrored={mirrored} />
      ) : (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingBottom: 150, backgroundColor: '#0A1934' }}>
          <View style={{ padding: 16, borderRadius: 999, borderWidth: incoming || phase.includes('Ringing') ? 2 : 0, borderColor: '#086BFA', marginBottom: spacing.xl }}>
            <Avatar initials={initialsOf(primaryName)} color={colorForId(person?.id ?? id)} uri={person?.avatar ?? null} size={112} />
          </View>
          <AppText variant="title" tone="white" center>{primaryName}</AppText>
          <AppText tone="secondary" center style={{ marginTop: spacing.sm, color: '#CFD8EA' }}>
            {incoming ? `Incoming ${call?.mode} call…` : active && phase === 'Connected' ? formatDuration(elapsed) : phase}
          </AppText>
          {active && phase === 'Connected' ? <AppText tone="secondary" center style={{ marginTop: spacing.md, color: '#83B5FF', fontSize: 12 }}>Peer-to-peer encrypted media</AppText> : null}
        </View>
      )}

      {isVideo && active ? (
        <Pressable testID="video-swap" onPress={() => setSwap((v) => !v)} style={{ position: 'absolute', top: 38, left: 18, right: 18, zIndex: 3 }}>
          <AppText tone="white" style={{ fontWeight: '700' }}>{primaryName} · {formatDuration(elapsed)}</AppText>
          <AppText tone="secondary" style={{ color: '#D6E4FF', fontSize: 12 }}>{phase === 'Connected' ? 'Peer-to-peer encrypted media' : phase}</AppText>
        </Pressable>
      ) : null}

      {incoming ? (
        <View style={{ position: 'absolute', bottom: 54, left: 22, right: 22, flexDirection: 'row', gap: 14, justifyContent: 'center' }}>
          <View style={{ flex: 1 }}><Button label="Decline" variant="danger" onPress={decline} testID="call-decline" /></View>
          <View style={{ flex: 1 }}><Button label={call?.mode === 'video' ? 'Accept video' : 'Accept'} onPress={accept} testID="call-accept" /></View>
        </View>
      ) : null}

      {call && call.caller_id === meId && call.status === 'ringing' ? (
        <View style={{ position: 'absolute', bottom: 58, left: 28, right: 28 }}><Button label="Cancel call" variant="danger" onPress={end} testID="call-cancel" /></View>
      ) : null}

      {active ? (
        <View style={{ position: 'absolute', bottom: 34, left: 14, right: 14, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-around' }}>
          <CallControl icon={muted ? 'mic-off' : 'mic'} label={muted ? 'Unmute' : 'Mute'} onPress={toggleMute} testID="call-mute" />
          {isVideo ? <CallControl icon="camera-reverse" label="Flip" onPress={flipCamera} testID="call-flip" /> : null}
          <CallControl icon="call" label="End" danger onPress={end} testID="call-end" />
          <CallControl icon={videoOn ? 'videocam' : 'videocam-off'} label={videoOn ? 'Video off' : 'Video'} onPress={toggleVideo} testID="call-video-toggle" />
          <CallControl icon={speaker ? 'volume-high' : 'volume-medium'} label="Speaker" onPress={toggleSpeaker} testID="call-speaker" />
        </View>
      ) : null}

      {phase === 'Connecting…' ? <ActivityIndicator color="#83B5FF" style={{ position: 'absolute', top: 42, right: 22 }} /> : null}
      {error ? (
        <View style={{ position: 'absolute', left: 18, right: 18, bottom: active ? 124 : 150, padding: 12, borderRadius: 12, backgroundColor: '#29151B' }}>
          <AppText tone="danger" center style={{ fontSize: 12 }}>{error}</AppText>
        </View>
      ) : null}
      {call && ['declined', 'missed', 'ended', 'failed'].includes(call.status) ? (
        <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/calls')} style={{ position: 'absolute', top: 36, left: 18 }}>
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </Pressable>
      ) : null}
    </View>
  );
}

function CallControl({ icon, label, onPress, testID, danger = false }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; testID: string; danger?: boolean }) {
  return (
    <Pressable testID={testID} onPress={onPress} style={{ alignItems: 'center', gap: 7, minWidth: 48 }}>
      <View style={{ width: danger ? 58 : 48, height: danger ? 58 : 48, borderRadius: 40, backgroundColor: danger ? '#FF4757' : 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={22} color="#FFFFFF" />
      </View>
      <AppText tone="white" style={{ fontSize: 10.5 }}>{label}</AppText>
    </Pressable>
  );
}
