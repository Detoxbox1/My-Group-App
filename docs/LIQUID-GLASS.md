# Liquid Glass UI

My Group uses the MIT-licensed Android UI library from
[`AboodyAlaze/expo-liquid-glass-ui-android`](https://github.com/AboodyAlaze/expo-liquid-glass-ui-android)
(version `1.3.0`, installed as `expo-liquid-glass-ui-android`). Its Expo SDK 58 / React Native
0.88 baseline matches this project.

## Integration

- `LiquidGlassProvider` is installed once in `src/app/_layout.tsx` with adaptive `auto` quality.
- The shared `Card` renders as `GlassCard` on Android; on iOS and web it keeps the app's existing
  card appearance and entrance animation.
- Secondary buttons use the library's interactive `GlassButton` on Android. Branded primary and
  danger/ghost actions retain their existing styles.
- The shared glass surfaces use restrained tint, refraction, chroma, and highlight values.

The package contains Android native code, so a native rebuild is required after installation; it
will not run in Expo Go. Expo autolinking discovers the Android module from the package. Run:

```bash
npx expo prebuild --platform android --no-install
cd android && ./gradlew assembleRelease
```

The library's adaptive quality mode falls back to a lightweight frosted surface on older or
lower-powered devices. The native release build still needs validation on an Android SDK-equipped
machine/device before shipping.
