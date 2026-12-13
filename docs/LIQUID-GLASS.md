# Liquid glass on web and Android

The design and renderer are based on [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass), MIT licensed. Its controls target React DOM and WebGL2, not React Native.

## Platform routing

- **Web:** the existing Expo Router application continues to run in the browser through React Native Web. Platform-specific `GlassSurface.web.tsx` uses the reference project's WebGL2 `GlassLayer` renderer.
- **Android:** the native shell opens the same static web export locally in `react-native-webview`. That is how Android gets the React DOM/WebGL2 renderer without rewriting each existing screen or loading an external website.
- **iOS:** it stays on the native Expo interface and uses the shared Expo BlurView adaptation.

The Android build exports web assets during CI, copies them under `android/app/src/main/assets/webapp`, and rewrites root-relative bundle paths so the WebView can load them from the APK. `scripts/prepare-android-web.mjs` performs this packaging step.

## Shared surfaces

The shared glass primitive is used by buttons, cards, inputs, icon controls, badges, search, dialogs, feed posts, poll options, chat bubbles, the chat composer, and the bottom tab bar. Native spring press feedback remains in the app's motion component. The React DOM renderer retains the library's WebGL2 refraction and pointer behavior where supported; Android devices without WebGL2 fall back to the host's translucent tint and rim.

The WebGL2 engine files are vendored under `src/vendor/liquid-glass/` with the upstream MIT license.
