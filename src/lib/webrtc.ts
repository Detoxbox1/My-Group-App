/** Shared WebRTC surface. Platform-specific implementations: webrtc.web.ts / webrtc.native.ts. */
export interface MediaTrackLike {
  kind: string;
  enabled: boolean;
  stop(): void;
  applyConstraints?(constraints: MediaTrackConstraints): Promise<void>;
}

export interface MediaStreamLike {
  getTracks(): MediaTrackLike[];
  getAudioTracks(): MediaTrackLike[];
  getVideoTracks(): MediaTrackLike[];
  addTrack(track: MediaTrackLike): void;
  toURL?(): string;
}

export interface SessionDescriptionLike {
  type: string;
  sdp?: string;
}

export interface CandidateLike {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export interface PeerConnectionLike {
  onicecandidate: ((event: { candidate: CandidateLike | null }) => void) | null;
  ontrack: ((event: { streams: MediaStreamLike[]; track?: MediaTrackLike }) => void) | null;
  onconnectionstatechange: (() => void) | null;
  connectionState: string;
  signalingState: string;
  remoteDescription?: SessionDescriptionLike | null;
  addTrack(track: MediaTrackLike, stream: MediaStreamLike): unknown;
  createOffer(): Promise<SessionDescriptionLike>;
  createAnswer(): Promise<SessionDescriptionLike>;
  setLocalDescription(description: SessionDescriptionLike): Promise<void>;
  setRemoteDescription(description: SessionDescriptionLike): Promise<void>;
  addIceCandidate(candidate: CandidateLike): Promise<void>;
  close(): void;
  getSenders?(): { track: MediaTrackLike | null; replaceTrack(track: MediaTrackLike | null): Promise<void> }[];
}

export async function getCallMedia(mode: 'voice' | 'video'): Promise<MediaStreamLike> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone/camera access is unavailable on this device.');
  }
  return navigator.mediaDevices.getUserMedia({ audio: true, video: mode === 'video' });
}

export function createPeerConnection(): PeerConnectionLike {
  if (typeof RTCPeerConnection === 'undefined') throw new Error('WebRTC is unavailable on this device.');
  return new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  }) as unknown as PeerConnectionLike;
}
