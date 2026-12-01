import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CALC_START, pendingText, pressKey, type CalcKey } from '@/lib/calculator';
import { SUIT_SYMBOL, cardName, isRed, randomInt, rollDie, shuffledDeck, type Card } from '@/lib/random';
import { font, radius, space, useTheme } from '@/lib/theme';

import { NATIVE_DRIVER, Pop, PressableScale, haptic, useReduceMotion } from './motion';
import { Button, IconButton, NumberField, Row, Segmented, Text, toNumber } from './ui';

type Tool = 'calc' | 'dice' | 'card' | 'number';

const buzz = () => haptic('tap');

/** The button that opens the table tools. Lives in the top bar of a game, out of the way of score entry. */
export function TableToolsButton({ onPress }: { onPress: () => void }) {
  const t = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Table tools: calculator, dice, cards and random numbers"
      scaleTo={0.92}
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 36,
        paddingHorizontal: space.md,
        borderRadius: radius.pill,
        backgroundColor: t.goldBright,
        // The web header has no built-in edge padding; phones add their own.
        marginRight: Platform.OS === 'web' ? space.lg : 0,
      }}
    >
      <Ionicons name="calculator" size={16} color="#3A2A05" />
      <Ionicons name="dice" size={16} color="#3A2A05" />
      <Text variant="small" style={{ color: '#3A2A05', fontWeight: '800' }}>
        Tools
      </Text>
    </PressableScale>
  );
}

/** Bottom sheet holding the calculator, dice, card draw and random-number picker. */
export function TableToolsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [tool, setTool] = useState<Tool>('calc');

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      {/* Keeps the sheet, and its number fields, above the keyboard. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel="Close tools"
          onPress={onClose}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: t.scrim }}
        />
        <View
          style={{
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
            backgroundColor: t.card,
            borderTopLeftRadius: radius.lg + 4,
            borderTopRightRadius: radius.lg + 4,
            padding: space.lg,
            paddingBottom: insets.bottom + space.lg,
            gap: space.md,
          }}
        >
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="heading">Table tools</Text>
            <IconButton icon="close" label="Close tools" onPress={onClose} />
          </Row>
          <Segmented<Tool>
            options={[
              // Short enough to fit four tabs across a phone.
              { label: 'Calc', value: 'calc' },
              { label: 'Dice', value: 'dice' },
              { label: 'Card', value: 'card' },
              { label: 'Number', value: 'number' },
            ]}
            value={tool}
            onChange={setTool}
          />
          {/* All four stay mounted so the running sum, the deck and the last results survive switching tabs. */}
          <View style={{ display: tool === 'calc' ? 'flex' : 'none' }}>
            <CalculatorTool />
          </View>
          <View style={{ display: tool === 'dice' ? 'flex' : 'none' }}>
            <DiceTool />
          </View>
          <View style={{ display: tool === 'card' ? 'flex' : 'none' }}>
            <CardTool />
          </View>
          <View style={{ display: tool === 'number' ? 'flex' : 'none' }}>
            <NumberTool />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- Calculator ----------

type CalcButton = { key: CalcKey; label: string; name: string; kind?: 'op' | 'action' | 'equals' };

const CALC_ROWS: CalcButton[][] = [
  [
    { key: 'clear', label: 'C', name: 'Clear', kind: 'action' },
    { key: 'sign', label: '\u00b1', name: 'Plus or minus', kind: 'action' },
    { key: 'percent', label: '%', name: 'Percent', kind: 'action' },
    { key: '/', label: '\u00f7', name: 'Divide', kind: 'op' },
  ],
  [
    { key: '7', label: '7', name: '7' },
    { key: '8', label: '8', name: '8' },
    { key: '9', label: '9', name: '9' },
    { key: '*', label: '\u00d7', name: 'Multiply', kind: 'op' },
  ],
  [
    { key: '4', label: '4', name: '4' },
    { key: '5', label: '5', name: '5' },
    { key: '6', label: '6', name: '6' },
    { key: '-', label: '\u2212', name: 'Subtract', kind: 'op' },
  ],
  [
    { key: '1', label: '1', name: '1' },
    { key: '2', label: '2', name: '2' },
    { key: '3', label: '3', name: '3' },
    { key: '+', label: '+', name: 'Add', kind: 'op' },
  ],
  [
    { key: '0', label: '0', name: '0' },
    { key: '.', label: '.', name: 'Decimal point' },
    { key: 'back', label: '\u232B', name: 'Delete last digit', kind: 'action' },
    { key: '=', label: '=', name: 'Equals', kind: 'equals' },
  ],
];

function CalculatorTool() {
  const t = useTheme();
  const [state, setState] = useState(CALC_START);
  const press = (key: CalcKey) => {
    haptic('select');
    setState((current) => pressKey(current, key));
  };

  return (
    <View style={{ gap: space.sm }}>
      <View
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${pendingText(state)} ${state.display}`.trim()}
        style={{
          backgroundColor: t.sunken,
          borderRadius: radius.lg,
          paddingHorizontal: space.lg,
          paddingVertical: space.sm,
          minHeight: 84,
          justifyContent: 'flex-end',
          alignItems: 'flex-end',
        }}
      >
        <Text variant="small" tone="muted" style={{ fontVariant: ['tabular-nums'], minHeight: 18 }}>
          {pendingText(state)}
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          tone={state.error ? 'danger' : 'default'}
          style={{ fontSize: 44, lineHeight: 52, fontFamily: font.display, fontVariant: ['tabular-nums'] }}
        >
          {state.display}
        </Text>
      </View>
      {CALC_ROWS.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: space.sm }}>
          {row.map((button) => {
            const active = button.kind === 'op' && state.op === button.key && state.fresh;
            const background =
              button.kind === 'equals' ? t.accent : button.kind === 'op' ? (active ? t.accent : t.accentSoft) : button.kind === 'action' ? t.sunken : t.bg;
            const color = button.kind === 'equals' || active ? t.onAccent : button.kind === 'op' ? t.accent : t.text;
            return (
              <PressableScale
                key={button.key}
                accessibilityRole="button"
                accessibilityLabel={button.name}
                scaleTo={0.93}
                onPress={() => press(button.key)}
                style={{
                  flex: 1,
                  height: 52,
                  borderRadius: radius.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: background,
                  borderWidth: button.kind ? 0 : 1,
                  borderColor: t.border,
                }}
              >
                <Text style={{ color, fontSize: 22, lineHeight: 28, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{button.label}</Text>
              </PressableScale>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const STAGE_HEIGHT = 170;

function Stage({ children }: { children: ReactNode }) {
  return (
    <View style={{ height: STAGE_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: space.sm }}>
      {children}
    </View>
  );
}

// ---------- Dice ----------

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** Rocks its child from side to side while `active`, then settles upright. */
function Tumble({ active, children, lean }: { active: boolean; children: ReactNode; lean: number }) {
  const reduce = useReduceMotion();
  const [turn] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return;
    if (!active) {
      Animated.spring(turn, { toValue: 0, useNativeDriver: NATIVE_DRIVER, speed: 16, bounciness: 16 }).start();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(turn, { toValue: 1, duration: 90, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(turn, { toValue: -1, duration: 90, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, reduce, turn]);
  return (
    <Animated.View
      style={{
        transform: [
          { rotate: turn.interpolate({ inputRange: [-1, 1], outputRange: [`${-lean}deg`, `${lean}deg`] }) },
          { translateY: turn.interpolate({ inputRange: [-1, 0, 1], outputRange: [-6, 0, -6] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

function Die({ value }: { value: number }) {
  const t = useTheme();
  return (
    <View
      style={{
        boxShadow: '0 4px 10px rgba(0,0,0,0.2)',
        width: 96,
        height: 96,
        borderRadius: 18,
        padding: 12,
        backgroundColor: t.cardFace,
        borderWidth: 1,
        borderColor: t.border,
        flexDirection: 'row',
        flexWrap: 'wrap',
      }}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <View key={i} style={{ width: '33.33%', height: '33.33%', alignItems: 'center', justifyContent: 'center' }}>
          {PIPS[value].includes(i) ? (
            <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: t.cardBlack }} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

function DiceTool() {
  const [count, setCount] = useState<'1' | '2'>('1');
  const [dice, setDice] = useState<number[] | null>(null);
  const [rolling, setRolling] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const n = Number(count);

  useEffect(() => () => void (timer.current && clearInterval(timer.current)), []);

  const roll = () => {
    if (timer.current) clearInterval(timer.current);
    const fresh = () => Array.from({ length: n }, rollDie);
    let ticks = 0;
    setRolling(true);
    setDice(fresh());
    timer.current = setInterval(() => {
      setDice(fresh());
      if (++ticks >= 6) {
        if (timer.current) clearInterval(timer.current);
        timer.current = null;
        setRolling(false);
        buzz();
      }
    }, 70);
  };

  const shown = dice && dice.length === n ? dice : null;
  const total = shown ? shown.reduce((a, b) => a + b, 0) : 0;

  return (
    <View style={{ gap: space.lg }}>
      <Stage>
        {shown ? (
          <>
            <View
              style={{ flexDirection: 'row', gap: space.lg }}
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={rolling ? 'Rolling' : `Rolled ${shown.join(' and ')}${n > 1 ? `, total ${total}` : ''}`}
            >
              {shown.map((v, i) => (
                <Tumble key={i} active={rolling} lean={i % 2 ? -16 : 16}>
                  <Die value={v} />
                </Tumble>
              ))}
            </View>
            {n > 1 ? (
              <Text tone="muted" style={{ opacity: rolling ? 0 : 1 }}>
                Total {total}
              </Text>
            ) : null}
          </>
        ) : (
          <Text tone="muted">Roll {n === 1 ? 'a six-sided die' : 'two six-sided dice'}.</Text>
        )}
      </Stage>
      <Segmented
        options={[
          { label: 'One die', value: '1' },
          { label: 'Two dice', value: '2' },
        ]}
        value={count}
        onChange={setCount}
      />
      <Button label={shown ? 'Roll again' : 'Roll'} icon="dice" onPress={roll} />
    </View>
  );
}

// ---------- Cards ----------

function CardFace({ card }: { card: Card }) {
  const t = useTheme();
  const color = isRed(card) ? t.cardRed : t.cardBlack;
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`Drew the ${cardName(card)}`}
      style={{
        width: 104,
        height: 146,
        borderRadius: 12,
        backgroundColor: t.cardFace,
        borderWidth: 1,
        borderColor: t.border,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 6px 14px rgba(0,0,0,0.22)',
      }}
    >
      <Text style={{ color, fontSize: 40, lineHeight: 46, fontFamily: font.display }}>{card.rank}</Text>
      <Text style={{ color, fontSize: 40, lineHeight: 46 }}>{SUIT_SYMBOL[card.suit]}</Text>
    </View>
  );
}

function CardTool() {
  const [deck, setDeck] = useState<Card[]>(shuffledDeck);
  const [drawn, setDrawn] = useState<Card | null>(null);

  const draw = () => {
    setDrawn(deck[0]);
    setDeck(deck.slice(1));
    buzz();
  };
  const reshuffle = () => {
    setDeck(shuffledDeck());
    setDrawn(null);
  };

  return (
    <View style={{ gap: space.lg }}>
      <Stage>
        {drawn ? (
          <Pop trigger={deck.length}>
            <CardFace card={drawn} />
          </Pop>
        ) : (
          <Text tone="muted">Draw from a shuffled 52-card deck.</Text>
        )}
      </Stage>
      <Text variant="small" tone="muted" style={{ textAlign: 'center' }}>
        {deck.length === 0 ? 'The deck is empty.' : `${deck.length} cards left. Drawn cards stay out until you reshuffle.`}
      </Text>
      <Row>
        <Button label="Reshuffle" icon="shuffle" kind="secondary" onPress={reshuffle} style={{ flex: 1 }} />
        <Button label="Draw a card" disabled={deck.length === 0} onPress={draw} style={{ flex: 1.4 }} />
      </Row>
    </View>
  );
}

// ---------- Random number ----------

function NumberTool() {
  const [minText, setMinText] = useState('1');
  const [maxText, setMaxText] = useState('100');
  const [result, setResult] = useState<number | null>(null);
  const [picks, setPicks] = useState(0);
  const min = toNumber(minText);
  const max = toNumber(maxText);
  const valid = minText !== '' && maxText !== '' && minText !== '-' && maxText !== '-' && min < max;

  return (
    <View style={{ gap: space.lg }}>
      <Stage>
        {result === null ? (
          <Text tone="muted">Pick a number in any range you set.</Text>
        ) : (
          <Pop trigger={picks}>
            <Text
              accessibilityLiveRegion="polite"
              accessibilityLabel={`Picked ${result}`}
              adjustsFontSizeToFit
              numberOfLines={1}
              style={{ fontSize: 76, lineHeight: 88, fontFamily: font.display, fontVariant: ['tabular-nums'] }}
            >
              {result}
            </Text>
          </Pop>
        )}
      </Stage>
      <Row style={{ justifyContent: 'center', gap: space.md }}>
        <Text tone="muted">Between</Text>
        <NumberField
          label="Lowest number"
          value={minText}
          onChangeText={setMinText}
          allowNegative
          width={92}
        />
        <Text tone="muted">and</Text>
        <NumberField
          label="Highest number"
          value={maxText}
          onChangeText={setMaxText}
          allowNegative
          width={92}
        />
      </Row>
      {!valid ? (
        <Text variant="small" tone="danger" style={{ textAlign: 'center' }}>
          The second number must be higher than the first.
        </Text>
      ) : null}
      <Button
        label={result === null ? 'Pick a number' : 'Pick again'}
        disabled={!valid}
        onPress={() => {
          setResult(randomInt(min, max));
          setPicks((n) => n + 1);
          buzz();
        }}
      />
    </View>
  );
}
