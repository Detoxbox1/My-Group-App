import type { MediaTrackLike } from '@/lib/webrtc';

export async function flipCallCamera(track: MediaTrackLike, frontFacing: boolean): Promise<void> {
  await track.applyConstraints?.({ facingMode: frontFacing ? 'user' : 'environment' });
}
