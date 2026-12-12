import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

const MotionContext = createContext(false);

/** Respect the OS reduced-motion preference across all shared UI motion. */
export function MotionProvider({ children }: { children: ReactNode }) {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return <MotionContext.Provider value={reduceMotion}>{children}</MotionContext.Provider>;
}

export function useReduceMotion() {
  return useContext(MotionContext);
}

interface ScalePressableProps extends PressableProps {
  pressScale?: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A quick spring-scale response for tappable controls; no animation under Reduce Motion. */
export function ScalePressable({ pressScale = 0.97, disabled, onPressIn, onPressOut, style, ...rest }: ScalePressableProps) {
  const reduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));

  const handlePressIn = useCallback((event: Parameters<NonNullable<PressableProps['onPressIn']>>[0]) => {
    onPressIn?.(event);
    if (!disabled && !reduceMotion) {
      Animated.spring(scale, {
        toValue: pressScale,
        speed: 32,
        bounciness: 3,
        useNativeDriver: true,
      }).start();
    }
  }, [disabled, onPressIn, pressScale, reduceMotion, scale]);

  const handlePressOut = useCallback((event: Parameters<NonNullable<PressableProps['onPressOut']>>[0]) => {
    onPressOut?.(event);
    if (!reduceMotion) {
      Animated.spring(scale, {
        toValue: 1,
        speed: 30,
        bounciness: 4,
        useNativeDriver: true,
      }).start();
    }
  }, [onPressOut, reduceMotion, scale]);

  const animatedStyle: StyleProp<ViewStyle> = { transform: [{ scale }] };
  const combinedStyle: PressableProps['style'] = typeof style === 'function'
    ? (state: PressableStateCallbackType) => [style(state), animatedStyle]
    : [style, animatedStyle];

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={combinedStyle}
    />
  );
}

interface PulseViewProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  duration?: number;
  testID?: string;
}

/** Gentle looping pulse for transient status UI; stops completely under Reduce Motion. */
export function PulseView({ children, style, duration = 900, testID }: PulseViewProps) {
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: duration / 2, useNativeDriver: true, isInteraction: false }),
        Animated.timing(progress, { toValue: 0, duration: duration / 2, useNativeDriver: true, isInteraction: false }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [duration, progress, reduceMotion]);

  const opacity = progress.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1] });
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] });

  return (
    <Animated.View testID={testID} style={[style, { opacity, transform: [{ scale }] }]}>
      {children}
    </Animated.View>
  );
}

interface FadeInViewProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  delay?: number;
  duration?: number;
  testID?: string;
}

/** Brief fade-and-rise entrance for content cards. */
export function FadeInView({ children, style, delay = 0, duration = 220, testID }: FadeInViewProps) {
  const reduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(7));

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration, delay, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration, delay, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [delay, duration, opacity, reduceMotion, translateY]);

  return (
    <Animated.View testID={testID} style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
