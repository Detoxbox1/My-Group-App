import InCallManager from 'react-native-incall-manager';

export function beginCallAudio(mode: 'voice' | 'video'): void {
  InCallManager.start({ media: mode === 'video' ? 'video' : 'audio' });
  InCallManager.setForceSpeakerphoneOn(true);
}

export function setCallSpeaker(enabled: boolean): void {
  InCallManager.setForceSpeakerphoneOn(enabled);
}

export function endCallAudio(): void {
  InCallManager.stop();
}
