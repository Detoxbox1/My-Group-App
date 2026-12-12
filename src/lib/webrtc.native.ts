import { mediaDevices, RTCPeerConnection } from 'react-native-webrtc';

import type { MediaStreamLike, PeerConnectionLike } from './webrtc';

export async function getCallMedia(mode: 'voice' | 'video'): Promise<MediaStreamLike> {
  return (await mediaDevices.getUserMedia({ audio: true, video: mode === 'video' })) as unknown as MediaStreamLike;
}

export function createPeerConnection(): PeerConnectionLike {
  return new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  }) as unknown as PeerConnectionLike;
}
