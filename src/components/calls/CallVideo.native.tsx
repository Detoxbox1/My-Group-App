import { View } from 'react-native';
import { RTCView } from 'react-native-webrtc';

import type { MediaStreamLike } from '@/lib/webrtc';

export function CallVideo({ remote, local, localOnTop = true, mirrored = false }: {
  remote: MediaStreamLike | null;
  local: MediaStreamLike | null;
  localOnTop?: boolean;
  mirrored?: boolean;
}) {
  const mainStream = localOnTop ? remote : local;
  const pipStream = localOnTop ? local : remote;
  return (
    <View style={{ flex: 1, position: 'relative', backgroundColor: '#07132b' }}>
      {mainStream?.toURL ? <RTCView streamURL={mainStream.toURL()} objectFit="cover" mirror={!localOnTop && mirrored} style={{ flex: 1 }} testID="remote-video" /> : null}
      <View style={{ position: 'absolute', right: 14, top: 50, overflow: 'hidden', width: 108, height: 148, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' }}>
        {pipStream?.toURL ? <RTCView streamURL={pipStream.toURL()} objectFit="cover" mirror={localOnTop && mirrored} style={{ flex: 1 }} testID="local-video" /> : null}
      </View>
    </View>
  );
}
