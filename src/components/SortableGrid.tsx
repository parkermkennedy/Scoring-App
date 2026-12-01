import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme';

import { NATIVE_DRIVER, haptic, useReduceMotion } from './motion';
import { useScrollControl } from './ui';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** How close to the top or bottom of the screen a dragged item must be before the page scrolls. */
const EDGE_ZONE = 110;
const MAX_SCROLL_STEP = 16;

type Point = { x: number; y: number };

type DragState = {
  id: string;
  /** The item's slot when it was picked up. */
  start: Point;
  /** Where the finger was when the drag began, and where it is now. Screen coordinates. */
  grant: Point | null;
  finger: Point;
  /** How far the page has auto-scrolled during this drag. */
  scrolled: number;
  /** Where the item is drawn right now. */
  at: Point;
  order: string[];
  moving: boolean;
};

/**
 * A grid (or, with one column, a list) whose items are rearranged by pressing and holding one,
 * then dragging it. Holding it near the top or bottom of the screen scrolls the page.
 * A plain tap still opens the item.
 */
export function SortableGrid<T extends { id: string }>({
  items,
  columns,
  itemHeight,
  gap,
  renderItem,
  onReorder,
  onPressItem,
  labelOf,
}: {
  items: T[];
  columns: number;
  itemHeight: number;
  gap: number;
  renderItem: (item: T, lifted: boolean) => ReactNode;
  onReorder: (ids: string[]) => void;
  onPressItem: (item: T) => void;
  /** Read out for each item by screen readers. */
  labelOf: (item: T) => string;
}) {
  const scroll = useScrollControl();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  // The order while a drag is in progress; otherwise the items' own order is used.
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  const [dragPosition] = useState(() => new Animated.ValueXY());
  const drag = useRef<DragState | null>(null);
  /** Where a just-dropped item should glide home from. */
  const settleFrom = useRef<(Point & { id: string }) | null>(null);

  const order = dragOrder ?? items.map((item) => item.id);
  const cellWidth = width > 0 ? (width - gap * (columns - 1)) / columns : 0;
  const rows = Math.ceil(items.length / columns);
  const slotOf = (index: number): Point => ({
    x: (index % columns) * (cellWidth + gap),
    y: Math.floor(index / columns) * (itemHeight + gap),
  });

  /** Redraw the dragged item under the finger and shuffle the others if it has reached a new slot. */
  const follow = () => {
    const d = drag.current;
    if (!d || !d.grant) return;
    const x = clamp(d.start.x + d.finger.x - d.grant.x, -cellWidth / 3, width - cellWidth + cellWidth / 3);
    const y = clamp(d.start.y + d.finger.y - d.grant.y + d.scrolled, -itemHeight / 2, (rows - 1) * (itemHeight + gap) + itemHeight / 2);
    d.at = { x, y };
    dragPosition.setValue(d.at);

    const column = clamp(Math.round(x / (cellWidth + gap)), 0, columns - 1);
    const row = clamp(Math.round(y / (itemHeight + gap)), 0, rows - 1);
    const target = Math.min(row * columns + column, d.order.length - 1);
    const from = d.order.indexOf(d.id);
    if (target === from) return;
    const next = [...d.order];
    next.splice(from, 1);
    next.splice(target, 0, d.id);
    d.order = next;
    haptic('select');
    setDragOrder(next);
  };

  const begin = (id: string) => {
    const start = slotOf(order.indexOf(id));
    drag.current = { id, start, grant: null, finger: { x: 0, y: 0 }, scrolled: 0, at: start, order: [...order], moving: false };
    dragPosition.setValue(start);
    scroll.lock(true);
    haptic('tap');
    setDragOrder([...order]);
    setActiveId(id);
  };

  const end = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    scroll.lock(false);
    settleFrom.current = { id: d.id, ...d.at };
    if (d.order.join('|') !== items.map((item) => item.id).join('|')) onReorder(d.order);
    setActiveId(null);
    setDragOrder(null);
  };

  /** True if this item is the one being held; also notes that the finger has started to move. */
  const claim = (id: string) => {
    if (drag.current?.id !== id) return false;
    drag.current.moving = true;
    return true;
  };
  const touch = (x: number, y: number, first: boolean) => {
    const d = drag.current;
    if (!d) return;
    if (first) d.grant = { x, y };
    d.finger = { x, y };
    if (!first) follow();
  };
  /** Put the item down if it was picked up but never dragged. */
  const release = (id: string) => {
    if (drag.current?.id === id && !drag.current.moving) end();
  };
  /** Where a just-dropped item should glide home from, handed over once. */
  const takeSettle = (id: string): Point | null => {
    const from = settleFrom.current;
    if (from?.id !== id) return null;
    settleFrom.current = null;
    return { x: from.x, y: from.y };
  };

  // The gesture handlers are created once per item, so they reach the current drag through this.
  const actions = { begin, end, follow, claim, touch, release, takeSettle };
  const api = useRef(actions);
  useEffect(() => {
    api.current = actions;
  });

  // While an item is held near the top or bottom edge, keep scrolling the page and carry the item with it.
  useEffect(() => {
    if (!activeId) return;
    const timer = setInterval(() => {
      const d = drag.current;
      if (!d || !d.moving) return;
      const top = insets.top + EDGE_ZONE;
      const bottom = windowHeight - insets.bottom - EDGE_ZONE;
      let step = 0;
      if (d.finger.y < top) step = -MAX_SCROLL_STEP * clamp((top - d.finger.y) / EDGE_ZONE, 0.25, 1);
      else if (d.finger.y > bottom) step = MAX_SCROLL_STEP * clamp((d.finger.y - bottom) / EDGE_ZONE, 0.25, 1);
      if (step === 0) return;
      const moved = scroll.scrollBy(step);
      if (moved !== 0) {
        d.scrolled += moved;
        api.current.follow();
      }
    }, 16);
    return () => clearInterval(timer);
  }, [activeId, insets.top, insets.bottom, windowHeight, scroll]);

  // If the screen goes away mid-drag, don't leave the page locked.
  useEffect(() => () => scroll.lock(false), [scroll]);

  const move = (id: string, by: number) => {
    const from = order.indexOf(id);
    const to = clamp(from + by, 0, order.length - 1);
    if (to === from) return;
    const next = [...order];
    next.splice(from, 1);
    next.splice(to, 0, id);
    onReorder(next);
  };

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: rows > 0 ? rows * (itemHeight + gap) - gap : 0 }}
    >
      {width > 0
        ? items.map((item) => {
            const index = order.indexOf(item.id);
            return (
              <SortableItem
                key={item.id}
                id={item.id}
                slot={slotOf(index)}
                width={cellWidth}
                height={itemHeight}
                lifted={activeId === item.id}
                dragPosition={dragPosition}
                api={api}
                label={`${labelOf(item)}. Position ${index + 1} of ${items.length}`}
                onPress={() => onPressItem(item)}
                onNudge={(by) => move(item.id, by)}
              >
                {renderItem(item, activeId === item.id)}
              </SortableItem>
            );
          })
        : null}
    </View>
  );
}

type DragActions = {
  begin: (id: string) => void;
  end: () => void;
  follow: () => void;
  claim: (id: string) => boolean;
  touch: (x: number, y: number, first: boolean) => void;
  release: (id: string) => void;
  takeSettle: (id: string) => Point | null;
};

function SortableItem({
  id,
  slot,
  width,
  height,
  lifted,
  dragPosition,
  api,
  label,
  onPress,
  onNudge,
  children,
}: {
  id: string;
  slot: Point;
  width: number;
  height: number;
  lifted: boolean;
  dragPosition: Animated.ValueXY;
  api: React.RefObject<DragActions>;
  label: string;
  onPress: () => void;
  onNudge: (by: number) => void;
  children: ReactNode;
}) {
  const t = useTheme();
  const reduce = useReduceMotion();
  const [position] = useState(() => new Animated.ValueXY(slot));
  const [lift] = useState(() => new Animated.Value(0));

  // Glide to wherever this item now belongs: aside for a dragged neighbour, or home after being dropped.
  useEffect(() => {
    if (lifted) return;
    const from = api.current.takeSettle(id);
    if (from) position.setValue(from);
    if (reduce) {
      position.setValue(slot);
      return;
    }
    Animated.spring(position, { toValue: slot, useNativeDriver: NATIVE_DRIVER, speed: 18, bounciness: 5 }).start();
  }, [lifted, slot.x, slot.y, id, position, reduce, api]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    Animated.spring(lift, { toValue: lifted ? 1 : 0, useNativeDriver: NATIVE_DRIVER, speed: 30, bounciness: 6 }).start();
  }, [lifted, lift]);

  // These handlers only run in response to touches, never while rendering.
  const [responder] = useState(() =>
    PanResponder.create({
      // Taps and ordinary scrolling pass straight through; the drag only takes over once a long press has picked the item up.
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: () => api.current.claim(id),
      onMoveShouldSetPanResponderCapture: () => api.current.claim(id),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_event, gesture) => api.current.touch(gesture.moveX, gesture.moveY, true),
      onPanResponderMove: (_event, gesture) => api.current.touch(gesture.moveX, gesture.moveY, false),
      onPanResponderRelease: () => api.current.end(),
      onPanResponderTerminate: () => api.current.end(),
    }),
  );
  const place = lifted ? dragPosition : position;

  return (
    <Animated.View
      {...responder.panHandlers}
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 0,
          width,
          height,
          zIndex: lifted ? 10 : 0,
          transform: [
            { translateX: place.x },
            { translateY: place.y },
            { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) },
          ],
        },
        lifted ? { elevation: 10, borderRadius: 20, boxShadow: `0 12px 24px ${t.shadow}` } : null,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Press and hold, then drag, to move it"
        accessibilityActions={[
          { name: 'activate', label: 'Open' },
          { name: 'decrement', label: 'Move earlier' },
          { name: 'increment', label: 'Move later' },
        ]}
        onAccessibilityAction={(event) => {
          const action = event.nativeEvent.actionName;
          if (action === 'activate') onPress();
          else onNudge(action === 'increment' ? 1 : -1);
        }}
        delayLongPress={350}
        onPress={onPress}
        onLongPress={() => api.current.begin(id)}
        // Let go without dragging: put the item straight back down.
        onPressOut={() => api.current.release(id)}
        style={({ pressed }) => ({ flex: 1, opacity: pressed && !lifted ? 0.85 : 1 })}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
