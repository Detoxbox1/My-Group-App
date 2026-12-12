import { View } from 'react-native';
import type { MediaStreamLike } from '@/lib/webrtc';

export function CallAudio({ stream: _stream }: { stream: MediaStreamLike | null }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 0, height: 0 }} />;
}
