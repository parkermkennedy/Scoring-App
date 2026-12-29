import { Ionicons } from '@expo/vector-icons';
import type { Href, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTextScale } from '@/lib/prefs';
import { playerColor } from '@/lib/playerColors';
import { useStore } from '@/lib/store';
import { scaleTextStyle } from '@/lib/textScale';
import { font, radius, space, useTheme } from '@/lib/theme';

import { PressableScale, haptic, useReduceMotion } from './motion';

export type IconName = ComponentProps<typeof Ionicons>['name'];

type Tone = 'default' | 'muted' | 'accent' | 'danger' | 'gold' | 'onFelt' | 'onFeltMuted';
type Variant = 'body' | 'small' | 'label' | 'title' | 'heading' | 'display' | 'score';

const TEXT_VARIANTS: Record<Variant, TextStyle> = {
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 0.9, textTransform: 'uppercase' },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  heading: { fontSize: 22, lineHeight: 28, fontFamily: font.display },
  display: { fontSize: 34, lineHeight: 40, fontFamily: font.display },
  score: { fontSize: 30, lineHeight: 34, fontFamily: font.display, fontVariant: ['tabular-nums'] },
};

export function useToneColor(tone: Tone): string {
  const t = useTheme();
  return {
    default: t.text,
    muted: t.muted,
    accent: t.accent,
    danger: t.danger,
    gold: t.gold,
    onFelt: t.onFelt,
    onFeltMuted: t.onFeltMuted,
  }[tone];
}

export function Text({
  variant = 'body',
  tone = 'default',
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: Tone }) {
  const color = useToneColor(tone);
  const scale = useTextScale();
  return <RNText {...rest} style={scaleTextStyle([TEXT_VARIANTS[variant], { color }, style], scale)} />;
}

/** How far above the keyboard a focused field should sit. */
const KEYBOARD_GAP = 20;

type ScrollControl = {
  /** Stop or resume the page scrolling under the finger, such as while something is being dragged. */
  lock: (locked: boolean) => void;
  /** Scroll the page by up to `dy` and report how far it actually moved (0 at either end). */
  scrollBy: (dy: number) => number;
};

/** Lets something inside a screen take charge of its scrolling during a drag. */
const ScrollControlContext = createContext<ScrollControl>({ lock: () => {}, scrollBy: () => 0 });
export const useScrollControl = () => useContext(ScrollControlContext);
export const useScrollLock = () => useContext(ScrollControlContext).lock;

/** How long the page ignores touches after an entry is submitted, so a double tap can't submit the next one too. */
const SUBMIT_PAUSE_MS = 600;

const SubmitContext = createContext<(action: () => void) => void>((action) => action());

/**
 * Wraps saving a round or hand: runs it once, takes the page back to the scoreboard at the top,
 * and ignores further taps for a moment while the next blank entry appears.
 */
export const useSubmit = () => useContext(SubmitContext);

/** Lets a field ask its screen to scroll it clear of the keyboard when focus moves to it. */
const RevealContext = createContext<() => void>(() => {});

/**
 * Scrolling page body with consistent padding. `footerSpace` leaves room for a floating button.
 *
 * The page shrinks to end at the top of the keyboard, and whichever field has focus is
 * scrolled to sit just above it, so typing never happens behind the keyboard.
 */
export function Screen({
  children,
  footerSpace = 0,
  edgeToEdge,
}: {
  children: ReactNode;
  footerSpace?: number;
  /** Drop the top and side padding so a hero panel can reach the screen edges. */
  edgeToEdge?: boolean;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // The navigation header sits above this view, so the keyboard maths has to allow for it.
  const headerHeight = useHeaderHeight();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrolled = useRef(0);
  const keyboardTop = useRef<number | null>(null);
  const [scrollLocked, setScrollLocked] = useState(false);
  const contentHeight = useRef(0);
  const viewHeight = useRef(0);

  const control = useMemo<ScrollControl>(
    () => ({
      lock: setScrollLocked,
      scrollBy: (dy) => {
        const max = Math.max(0, contentHeight.current - viewHeight.current);
        const next = Math.max(0, Math.min(max, scrolled.current + dy));
        const moved = next - scrolled.current;
        if (moved !== 0) {
          scroll.current?.scrollTo({ y: next, animated: false });
          // Updated here as well as in onScroll so back-to-back calls don't overshoot.
          scrolled.current = next;
        }
        return moved;
      },
    }),
    [],
  );

  const reduceMotion = useReduceMotion();
  const [paused, setPaused] = useState(false);
  const pauseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (pauseTimer.current) clearTimeout(pauseTimer.current);
    },
    [],
  );
  const submit = useCallback(
    (action: () => void) => {
      // Checked through the ref because a second tap can land before `paused` has been drawn.
      if (pauseTimer.current) return;
      pauseTimer.current = setTimeout(() => {
        pauseTimer.current = null;
        setPaused(false);
      }, SUBMIT_PAUSE_MS);
      setPaused(true);
      action();
      scroll.current?.scrollTo({ y: 0, animated: !reduceMotion });
    },
    [reduceMotion],
  );

  const reveal = useCallback(() => {
    // Wait a beat so the page has finished resizing for the keyboard before measuring.
    setTimeout(() => {
      const top = keyboardTop.current;
      // Always null on web, which has no on-screen keyboard events and no currentlyFocusedInput either.
      if (top === null) return;
      const input = TextInput.State.currentlyFocusedInput();
      if (!input) return;
      input.measureInWindow((_x, y, _width, height) => {
        const hidden = y + height + KEYBOARD_GAP - top;
        if (hidden > 0) scroll.current?.scrollTo({ y: scrolled.current + hidden, animated: true });
      });
    }, 80);
  }, []);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (e) => {
      keyboardTop.current = e.endCoordinates.screenY;
      reveal();
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      keyboardTop.current = null;
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [reveal]);

  return (
    <ScrollControlContext.Provider value={control}>
    <RevealContext.Provider value={reveal}>
    <SubmitContext.Provider value={submit}>
      {/* Android apps draw edge to edge, so the window no longer resizes itself for the keyboard: both platforms need this. */}
      <KeyboardAvoidingView pointerEvents={paused ? 'none' : 'auto'} style={{ flex: 1, backgroundColor: t.bg }} behavior="padding" keyboardVerticalOffset={headerHeight}>
        <ScrollView
          ref={scroll}
          scrollEnabled={!scrollLocked}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => {
            scrolled.current = e.nativeEvent.contentOffset.y;
          }}
          onContentSizeChange={(_width, height) => {
            contentHeight.current = height;
          }}
          onLayout={(e) => {
            viewHeight.current = e.nativeEvent.layout.height;
          }}
          contentContainerStyle={{
            padding: edgeToEdge ? 0 : space.lg,
            paddingBottom: insets.bottom + space.xl + footerSpace,
            gap: space.lg,
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
          }}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SubmitContext.Provider>
    </RevealContext.Provider>
    </ScrollControlContext.Provider>
  );
}

export function useCardStyle(): ViewStyle {
  const t = useTheme();
  return {
    backgroundColor: t.card,
    borderColor: t.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    boxShadow: `0 2px 8px ${t.shadow}`,
  };
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const card = useCardStyle();
  return <View style={[card, { padding: space.lg, gap: space.md }, style]}>{children}</View>;
}

/** A green "table felt" panel with faint suit marks, used for heroes and the live scoreboard. */
export function Felt({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const mark = (glyph: string, pos: TextStyle, size: number, rotate: string) => (
    <RNText
      style={[{ position: 'absolute', fontSize: size, lineHeight: size * 1.1, color: t.feltLine, transform: [{ rotate }] }, pos]}
    >
      {glyph}
    </RNText>
  );
  return (
    <View style={[{ backgroundColor: t.felt, borderRadius: radius.xl, overflow: 'hidden', padding: space.lg, gap: space.md }, style]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {mark('♠', { top: -18, right: 14 }, 110, '14deg')}
        {mark('♥', { bottom: -30, left: -8 }, 120, '-16deg')}
        {mark('♦', { top: 46, right: 120 }, 44, '8deg')}
      </View>
      {children}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.sm }, style]}>{children}</View>;
}

export function SectionLabel({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text variant="label" tone="muted" style={[{ marginBottom: -space.sm, marginLeft: space.xs }, style]}>
      {children}
    </Text>
  );
}

export const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?';

/** A player's coloured initials. The colour is tied to their id, so it follows them through every game. */
export function Avatar({ id, name, size = 36, ring }: { id: string; name: string; size?: number; ring?: string }) {
  const slot = useStore().data.players.find((p) => p.id === id)?.color;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: playerColor(id, slot),
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: ring ? 2 : 0,
        borderColor: ring,
      }}
    >
      <RNText style={{ color: '#FFFFFF', fontSize: size * 0.4, fontWeight: '700' }}>{initialsOf(name)}</RNText>
    </View>
  );
}

/** Overlapping avatars, with "+2" when there are more than fit. */
export function AvatarStack({
  players,
  size = 28,
  max = 5,
  ring,
  extraTone = 'muted',
}: {
  players: { id: string; name: string }[];
  size?: number;
  max?: number;
  /** Outline around each avatar; matches the surface behind so they look cut out of it. */
  ring: string;
  /** Colour of the "+2", which has to stand out from that surface. */
  extraTone?: Tone;
}) {
  const extraColor = useToneColor(extraTone);
  const shown = players.slice(0, max);
  const extra = players.length - shown.length;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {shown.map((p, i) => (
        <View key={p.id} style={{ marginLeft: i === 0 ? 0 : -size * 0.28 }}>
          <Avatar id={p.id} name={p.name} size={size} ring={ring} />
        </View>
      ))}
      {extra > 0 ? (
        <RNText style={{ marginLeft: 6, color: extraColor, fontSize: 13, fontWeight: '700' }}>+{extra}</RNText>
      ) : null}
    </View>
  );
}

/** The round "D" marker that sits beside whoever is dealing. */
export function DealerPuck({ size = 20 }: { size?: number }) {
  const t = useTheme();
  return (
    <View
      accessibilityLabel="Dealer"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: t.goldBright,
        borderWidth: 1.5,
        borderColor: '#FFF6DA',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <RNText style={{ fontSize: size * 0.55, lineHeight: size * 0.75, fontWeight: '800', color: '#3A2A05' }}>D</RNText>
    </View>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'ghost' | 'onFelt';

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  compact,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const scale = useTextScale();
  const bg = { primary: t.accent, secondary: t.sunken, danger: t.dangerSoft, ghost: 'transparent', onFelt: t.feltLine }[kind];
  const fg = { primary: t.onAccent, secondary: t.text, danger: t.danger, ghost: t.accent, onFelt: t.onFelt }[kind];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        if (kind === 'primary') haptic('tap');
        onPress();
      }}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.sm,
          backgroundColor: bg,
          borderRadius: compact ? radius.md : radius.lg,
          minHeight: compact ? 38 : 52,
          paddingHorizontal: compact ? space.md : space.lg,
          opacity: disabled ? 0.4 : 1,
          boxShadow: kind === 'primary' && !disabled && !compact ? `0 4px 10px ${t.shadow}` : undefined,
        },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={compact ? 16 : 18} color={fg} /> : null}
      <RNText style={{ color: fg, fontSize: (compact ? 14 : 17) * scale, fontWeight: '700', textAlign: 'center', flexShrink: 1 }}>{label}</RNText>
    </PressableScale>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  disabled,
  tone = 'default',
  size = 20,
}: {
  icon: IconName;
  /** Accessibility label. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: Tone;
  size?: number;
}) {
  const t = useTheme();
  const color = useToneColor(tone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.pill,
        backgroundColor: pressed ? t.sunken : 'transparent',
        opacity: disabled ? 0.25 : 1,
      })}
    >
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Chip({
  label,
  onPress,
  selected,
  disabled,
  accessibilityLabel,
  leading,
}: {
  label: string;
  onPress?: () => void;
  selected?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Something small to show before the label, such as an avatar. */
  leading?: ReactNode;
}) {
  const t = useTheme();
  const scale = useTextScale();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      disabled={disabled || !onPress}
      scaleTo={0.92}
      onPress={() => {
        haptic('select');
        onPress?.();
      }}
      style={{
        flexDirection: 'row',
        gap: 6,
        minHeight: 38 * scale,
        minWidth: 46,
        paddingLeft: leading ? 5 : space.md,
        paddingRight: space.md,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.pill,
        backgroundColor: selected ? t.accent : t.sunken,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {leading}
      <RNText
        numberOfLines={1}
        style={{ color: selected ? t.onAccent : t.text, fontSize: 14 * scale, fontWeight: '700', fontVariant: ['tabular-nums'] }}
      >
        {label}
      </RNText>
    </PressableScale>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const t = useTheme();
  const scale = useTextScale();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.sunken, borderRadius: radius.md + 2, padding: 4, gap: 4 }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) haptic('select');
              onChange(o.value);
            }}
            style={{
              flex: 1,
              minHeight: 40 * scale,
              paddingHorizontal: space.sm,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.md - 2,
              backgroundColor: active ? t.card : 'transparent',
              boxShadow: active ? `0 1px 4px ${t.shadow}` : undefined,
            }}
          >
            <RNText
              numberOfLines={1}
              style={{ color: active ? t.text : t.muted, fontSize: 14 * scale, fontWeight: active ? '700' : '500' }}
            >
              {o.label}
            </RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 99,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** What is being counted, for screen readers. */
  label: string;
}) {
  const t = useTheme();
  const scale = useTextScale();
  const btn = (delta: number, icon: IconName, name: string) => {
    const next = value + delta;
    const off = next < min || next > max;
    return (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${name} ${label}`}
        accessibilityState={{ disabled: off }}
        disabled={off}
        scaleTo={0.88}
        onPress={() => {
          haptic('select');
          onChange(next);
        }}
        hitSlop={4}
        style={{
          width: 42,
          height: 42,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: delta > 0 ? t.accentSoft : t.sunken,
          opacity: off ? 0.3 : 1,
        }}
      >
        <Ionicons name={icon} size={20} color={delta > 0 ? t.accent : t.text} />
      </PressableScale>
    );
  };
  return (
    <Row>
      {btn(-1, 'remove', 'Decrease')}
      <RNText
        accessibilityLabel={`${label}: ${value}`}
        style={{ minWidth: 34 * scale, textAlign: 'center', color: t.text, fontSize: 24 * scale, lineHeight: 30 * scale, fontFamily: font.display, fontVariant: ['tabular-nums'] }}
      >
        {value}
      </RNText>
      {btn(1, 'add', 'Increase')}
    </Row>
  );
}

export function Field({ style, onFocus, ...rest }: TextInputProps) {
  const t = useTheme();
  const scale = useTextScale();
  const reveal = useContext(RevealContext);
  return (
    <TextInput
      placeholderTextColor={t.muted}
      selectionColor={t.accent}
      {...rest}
      onFocus={(e) => {
        // Covers moving from one field to another while the keyboard is already up.
        reveal();
        onFocus?.(e);
      }}
      style={scaleTextStyle<TextStyle>(
        [
        {
          minHeight: 46 * scale,
          // Lets the field shrink inside a row on web, where inputs have an intrinsic width.
          minWidth: 0,
          paddingHorizontal: space.md,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: t.border,
          backgroundColor: t.bg,
          color: t.text,
          fontSize: 16,
        },
        style,
        ],
        scale,
      )}
    />
  );
}

/** Compact numeric input. The value is kept as text so partial entries like "-" survive. */
export function NumberField({
  value,
  onChangeText,
  label,
  allowNegative,
  width = 76,
  placeholder = '0',
}: {
  value: string;
  onChangeText: (text: string) => void;
  label: string;
  allowNegative?: boolean;
  width?: number;
  placeholder?: string;
}) {
  const scale = useTextScale();
  return (
    <Field
      accessibilityLabel={label}
      value={value}
      placeholder={placeholder}
      onChangeText={(text) => onChangeText(cleanNumber(text, !!allowNegative))}
      keyboardType={allowNegative && Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'number-pad'}
      inputMode="numeric"
      selectTextOnFocus
      maxLength={6}
      style={{ width: width * scale, textAlign: 'center', fontSize: 20, fontFamily: font.displaySoft, fontVariant: ['tabular-nums'] }}
    />
  );
}

function cleanNumber(text: string, allowNegative: boolean): string {
  const digits = text.replace(/[^0-9]/g, '');
  return allowNegative && text.trim().startsWith('-') ? `-${digits}` : digits;
}

/** Parse a NumberField's text; blank or a lone "-" counts as 0. */
export const toNumber = (text: string) => {
  const n = parseInt(text, 10);
  return Number.isFinite(n) ? n : 0;
};

export function EmptyState({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl, paddingHorizontal: space.lg }}>
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: t.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: space.sm,
        }}
      >
        <Ionicons name={icon} size={32} color={t.accent} />
      </View>
      <Text variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      <Text tone="muted" style={{ textAlign: 'center' }}>
        {body}
      </Text>
    </View>
  );
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.border }} />;
}

/**
 * A panel that slides up from the bottom over a dimmed screen, e.g. for fixing a past round.
 * `footer` stays pinned under the scrolling body so the save button is always in reach.
 */
export function Sheet({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel="Close"
          onPress={onClose}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: t.scrim }}
        />
        <View
          style={{
            width: '100%',
            maxWidth: 640,
            maxHeight: '90%',
            alignSelf: 'center',
            backgroundColor: t.card,
            borderTopLeftRadius: radius.lg + 4,
            borderTopRightRadius: radius.lg + 4,
            paddingTop: space.lg,
            paddingBottom: insets.bottom + space.lg,
            gap: space.md,
          }}
        >
          <Row style={{ justifyContent: 'space-between', paddingHorizontal: space.lg }}>
            <Text variant="heading" style={{ flex: 1 }}>
              {title}
            </Text>
            <IconButton icon="close" label="Close" onPress={onClose} />
          </Row>
          {/* The sheet sits above the screen's own scroll view, so its fields must not try to scroll that. */}
          <RevealContext.Provider value={noop}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.md }}>
              {children}
            </ScrollView>
          </RevealContext.Provider>
          {footer ? <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const noop = () => {};

/** Ask before a destructive action. Uses the native alert on phones and the browser dialog on web. */
export function confirmAction(title: string, message: string, actionLabel: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: actionLabel, style: 'destructive', onPress: onConfirm },
  ]);
}

/** For actions that erase a lot: a warning, then a second "are you sure" before anything happens. */
export function confirmTwice(title: string, message: string, actionLabel: string, onConfirm: () => void) {
  confirmAction(title, message, 'Continue', () =>
    // A short pause lets the first dialog close before the second opens on iOS.
    setTimeout(() => confirmAction('Are you sure?', `${title} This cannot be undone.`, actionLabel, onConfirm), 300),
  );
}

/** A simple message with an OK button. */
export function notify(title: string, message: string) {
  if (Platform.OS === 'web') globalThis.alert?.(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

/** Go back, or to `fallback` when the screen was opened directly and has nothing behind it. */
export function goBack(router: ReturnType<typeof useRouter>, fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

export const formatSigned = (n: number) => (n > 0 ? `+${n}` : `${n}`);
export const formatPercent = (fraction: number) => `${Math.round(fraction * 100)}%`;

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
