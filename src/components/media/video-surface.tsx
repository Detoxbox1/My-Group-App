import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView, type VideoContentFit } from 'expo-video';
import { useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

interface VideoSurfaceProps {
  uri: string;
  style: StyleProp<ViewStyle>;
  contentFit?: VideoContentFit;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  paused?: boolean;
  testID?: string;
  onProgress?: (currentSeconds: number, durationSeconds: number) => void;
  onDuration?: (durationSeconds: number) => void;
  onEnd?: () => void;
}

/** Cross-platform video playback for picked media and shared feed/story videos. */
export function VideoSurface({
  uri,
  style,
  contentFit = 'cover',
  autoPlay = true,
  loop = false,
  muted = true,
  paused = false,
  testID,
  onProgress,
  onDuration,
  onEnd,
}: VideoSurfaceProps) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = muted;
    instance.loop = loop;
    if (autoPlay) instance.play();
  });

  useEffect(() => {
    if (paused) player.pause();
    else if (autoPlay) player.play();
  }, [autoPlay, paused, player]);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    onProgress?.(currentTime, player.duration);
  });
  useEventListener(player, 'sourceLoad', ({ duration }) => onDuration?.(duration));
  useEventListener(player, 'playToEnd', () => onEnd?.());

  return (
    <VideoView
      testID={testID}
      player={player}
      style={style}
      contentFit={contentFit}
      nativeControls
      allowsPictureInPicture={false}
      surfaceType="textureView"
    />
  );
}
