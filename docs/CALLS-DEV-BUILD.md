# B5 Calls — native development build notes

B5 uses `react-native-webrtc` plus `react-native-incall-manager`. These are native modules: **Expo Go cannot run calls**. Install the project's EAS internal development build (with `expo-dev-client`) or a locally prebuilt app.

## Android development APK

```sh
npx eas-cli build --profile development --platform android
```

After installing the APK, start Metro for the dev client:

```sh
npx expo start --dev-client
```

The EAS development profile is in `eas.json`. The WebRTC Expo config plugin adds camera/microphone permission strings and Android camera/audio/network permissions. Android min SDK is raised by that plugin to 24.

## iOS development simulator build

```sh
npx eas-cli build --profile development --platform ios
```

Install the simulator build and launch it with the development server. The config plugin supplies `NSCameraUsageDescription` and `NSMicrophoneUsageDescription`.

## Network/reliability caveat before public release

Calls are direct WebRTC peer connections and the client currently includes a STUN server for candidate discovery. The QA two-browser test verifies offer/answer/ICE exchange and real Chromium media streams in this environment. **STUN-only is not sufficient for reliable calls across every carrier, VPN, or symmetric NAT.** Before a public rollout, provision a TURN relay and issue short-lived credentials from a trusted server (never embed permanent TURN credentials in `EXPO_PUBLIC_*`). Background/terminated-app ringing also needs push/VoIP delivery; the current incoming-call watcher works while the app is running and connected.
