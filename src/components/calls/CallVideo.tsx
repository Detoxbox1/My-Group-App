import { createElement, useEffect } from 'react';
import { View } from 'react-native';

import type { MediaStreamLike } from '@/lib/webrtc';

export function CallVideo({ remote, local, localOnTop = true, mirrored = false }: {
  remote: MediaStreamLike | null;
  local: MediaStreamLike | null;
  localOnTop?: boolean;
  mirrored?: boolean;
}) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const remoteVideo = document.getElementById('mygroup-remote-video') as HTMLVideoElement | null;
    if (remoteVideo) remoteVideo.srcObject = remote as MediaStream | null;
  }, [remote, localOnTop]);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const localVideo = document.getElementById('mygroup-local-video') as HTMLVideoElement | null;
    if (localVideo) localVideo.srcObject = local as MediaStream | null;
  }, [local, localOnTop]);

  const main = createElement('video', {
    id: localOnTop ? 'mygroup-remote-video' : 'mygroup-local-video',
    autoPlay: true,
    playsInline: true,
    muted: !localOnTop,
    style: { width: '100%', height: '100%', objectFit: 'cover', background: '#07132b', transform: !localOnTop && mirrored ? 'scaleX(-1)' : undefined },
    'data-testid': 'remote-video',
  });
  const pip = createElement('video', {
    id: localOnTop ? 'mygroup-local-video' : 'mygroup-remote-video',
    autoPlay: true,
    playsInline: true,
    muted: localOnTop,
    style: { width: 108, height: 148, objectFit: 'cover', borderRadius: 14, transform: localOnTop && mirrored ? 'scaleX(-1)' : undefined },
    'data-testid': 'local-video',
  });
  return (
    <View style={{ flex: 1, position: 'relative', backgroundColor: '#07132b' }}>
      {main}
      <View style={{ position: 'absolute', right: 14, top: 50, overflow: 'hidden', width: 108, height: 148, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' }}>
        {pip}
      </View>
    </View>
  );
}
