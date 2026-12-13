# Native glass surfaces

The interaction and visual direction follows [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass): clear glass controls, frosted panels, a restrained rim, and spring press feedback. That repository targets React DOM, Tailwind CSS v4, and WebGL2; it is not a React Native component package. The app therefore uses a native-compatible rendering layer rather than importing its web controls.

## Implementation

- `src/components/ui/glass-surface.tsx` is the shared native glass primitive.
- `expo-blur` provides the platform blur. On Android 12+ the surface uses Expo's `dimezisBlurViewSdk31Plus` method with a root `BlurTargetView`; earlier Android versions keep the translucent tint/rim fallback.
- Shared cards, buttons, inputs, search, icon controls, badges, dialogs, feed posts, poll options, chat bubbles, and the bottom tab bar use this primitive.
- Existing `ScalePressable` supplies a small spring response; reduced-motion settings remain respected.

The native adaptation intentionally follows the reference's fallback colors and hierarchy. The original WebGL2 lens/refraction renderer and its pointer physics are not running in this React Native app, so this is a native visual/interaction match rather than a pixel-identical rendering of the web demo.
