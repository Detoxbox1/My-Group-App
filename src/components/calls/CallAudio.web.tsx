import { createElement, useEffect } from 'react';
import { View } from 'react-native';
import type { MediaStreamLike } from '@/lib/webrtc';

export function CallAudio({ stream }: { stream: MediaStreamLike | null }) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const audio = document.getElementById('mygroup-call-audio') as HTMLAudioElement | null;
    if (audio) {
      audio.srcObject = stream as MediaStream | null;
      if (stream) void audio.play().catch(() => {});
    }
  }, [stream]);
  return (
    <View style={{ width: 0, height: 0, overflow: 'hidden' }}>
      {createElement('audio', { id: 'mygroup-call-audio', autoPlay: true, playsInline: true, 'data-testid': 'remote-audio' })}
    </View>
  );
}
