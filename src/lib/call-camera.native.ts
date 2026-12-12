import type { MediaTrackLike } from '@/lib/webrtc';

interface SwitchableTrack extends MediaTrackLike {
  _switchCamera?: () => void;
}

export async function flipCallCamera(track: MediaTrackLike, _frontFacing: boolean): Promise<void> {
  const nativeTrack = track as SwitchableTrack;
  if (nativeTrack._switchCamera) nativeTrack._switchCamera();
  else await nativeTrack.applyConstraints?.({ facingMode: _frontFacing ? 'user' : 'environment' });
}
