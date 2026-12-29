import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text as RNText,
  useWindowDimensions,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { getSettings, useAppliedSettings, useTextScale } from '@/lib/prefs';
import { scaleTextStyle } from '@/lib/textScale';
import { CONFETTI_COLORS } from '@/lib/theme';

/** The native animation driver is not available on web. */
export const NATIVE_DRIVER = Platform.OS !== 'web';

export function useReduceMotion(): boolean {
  const { animations } = useAppliedSettings();
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch((err) => {
      console.warn('Could not read reduce-motion setting:', err);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  // Motion is skipped when the phone asks for less of it, or when it is switched off in Settings.
  return reduce || !animations;
}

type HapticKind = 'tap' | 'select' | 'success' | 'win';

/** Light physical feedback on phones. Does nothing on web. */
export function haptic(kind: HapticKind = 'tap') {
  if (Platform.OS === 'web' || !getSettings().haptics) return;
  const run =
    kind === 'select'
      ? Haptics.selectionAsync()
      : kind === 'success' || kind === 'win'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  run.catch((err) => {
    console.warn('Could not play haptic feedback:', err);
  });
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A pressable that dips slightly under the finger and springs back. */
export function PressableScale({
  children,
  style,
  scaleTo = 0.96,
  disabled,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (value: number) =>
    Animated.spring(scale, { toValue: value, useNativeDriver: NATIVE_DRIVER, speed: 40, bounciness: 8 }).start();
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** Fades and lifts its children into place when first shown. `index` staggers items in a list. */
export function Rise({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 320,
      delay: Math.min(index, 8) * 45,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [progress, index]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [reduce ? 0 : 14, 0] });
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** Springs in from slightly small whenever `trigger` changes. Used for results that should land with weight. */
export function Pop({ children, trigger, style }: { children: ReactNode; trigger: unknown; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduce) return;
    scale.setValue(0.8);
    Animated.spring(scale, { toValue: 1, useNativeDriver: NATIVE_DRIVER, speed: 14, bounciness: 14 }).start();
  }, [trigger, reduce, scale]);
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}

/** A number that counts from its old value to its new one. */
export function CountUp({ value, style, format = String }: { value: number; style?: StyleProp<TextStyle>; format?: (n: number) => string }) {
  const reduce = useReduceMotion();
  const scale = useTextScale();
  const [shown, setShown] = useState(value);
  const previous = useRef(value);

  useEffect(() => {
    const from = previous.current;
    previous.current = value;
    if (from === value || reduce) {
      setShown(value);
      return;
    }
    const progress = new Animated.Value(0);
    const id = progress.addListener(({ value: p }) => setShown(Math.round(from + (value - from) * p)));
    Animated.timing(progress, { toValue: 1, duration: 480, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() =>
      setShown(value),
    );
    return () => {
      progress.stopAnimation();
      progress.removeListener(id);
    };
  }, [value, reduce]);

  return (
    <RNText accessibilityLabel={format(value)} style={scaleTextStyle(style, scale)}>
      {format(shown)}
    </RNText>
  );
}

/** A bar that grows to `fraction` (0 to 1) of its track. */
export function GrowBar({ fraction, color, track, height = 8 }: { fraction: number; color: string; track: string; height?: number }) {
  const [width] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(width, {
      toValue: Math.max(0, Math.min(1, fraction)),
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [fraction, width]);
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View
        style={{
          height: '100%',
          borderRadius: height,
          backgroundColor: color,
          width: width.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
        }}
      />
    </View>
  );
}

const PIECES = 44;

/** One burst of confetti falling over the whole screen. Renders nothing when motion is reduced. */
export function Confetti({ onDone }: { onDone?: () => void }) {
  const reduce = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));

  // Random layout is fixed once per burst, when the component mounts.
  const [pieces] = useState(() =>
    Array.from({ length: PIECES }, (_, i) => ({
      x: Math.random() * width,
      drift: (Math.random() - 0.5) * 140,
      size: 6 + Math.random() * 7,
      spin: (Math.random() > 0.5 ? 1 : -1) * (2 + Math.random() * 4),
      start: Math.random() * 0.35,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      round: i % 3 === 0,
    })),
  );

  useEffect(() => {
    if (reduce) {
      onDone?.();
      return;
    }
    Animated.timing(progress, { toValue: 1, duration: 2600, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }).start(() =>
      onDone?.(),
    );
    // Runs once per mount; a new burst mounts a new Confetti.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);

  if (reduce) return null;

  return (
    // Clipped so drifting pieces never widen the page and make it scroll sideways on web.
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {pieces.map((p, i) => {
        const end = Math.min(1, p.start + 0.65);
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: p.x,
              top: -20,
              width: p.size,
              height: p.round ? p.size : p.size * 1.8,
              borderRadius: p.round ? p.size : 2,
              backgroundColor: p.color,
              opacity: progress.interpolate({ inputRange: [0, p.start, end - 0.1, end], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
              transform: [
                { translateY: progress.interpolate({ inputRange: [p.start, end], outputRange: [0, height + 40], extrapolate: 'clamp' }) },
                { translateX: progress.interpolate({ inputRange: [p.start, end], outputRange: [0, p.drift], extrapolate: 'clamp' }) },
                { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin * 360}deg`] }) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
