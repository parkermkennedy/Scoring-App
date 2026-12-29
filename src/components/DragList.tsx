import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

import { useTheme } from '@/lib/theme';

import { NATIVE_DRIVER, haptic } from './motion';
import { useScrollLock } from './ui';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

type Drag = { from: number; to: number };

/**
 * A list whose rows can be dragged into a new order by their grip handle.
 * Rows are a fixed height so the drop position can be worked out from how far the finger has moved.
 */
export function DragList<T extends { id: string }>({
  items,
  rowHeight,
  renderRow,
  onReorder,
  nameOf,
}: {
  items: T[];
  rowHeight: number;
  /** Render one row. Place `handle` wherever the grip should go. */
  renderRow: (item: T, index: number, handle: ReactNode) => ReactNode;
  onReorder: (from: number, to: number) => void;
  /** Name read out for the grip, e.g. the player's name. */
  nameOf: (item: T) => string;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  // The same drag, for the touch handlers: they need its latest value, and must act on it exactly once.
  const current = useRef<Drag | null>(null);
  const update = (next: Drag | null) => {
    current.current = next;
    setDrag(next);
  };
  // How far the dragged row has travelled from its slot.
  const [travel] = useState(() => new Animated.Value(0));
  const lockScroll = useScrollLock();

  const end = () => {
    lockScroll(false);
    const done = current.current;
    update(null);
    travel.setValue(0);
    if (done && done.from !== done.to) onReorder(done.from, done.to);
  };

  return (
    <View>
      {items.map((item, index) => {
        // Rows between the dragged row's old and new slots step aside by one place.
        let shift = 0;
        if (drag && index !== drag.from) {
          if (drag.from < drag.to && index > drag.from && index <= drag.to) shift = -1;
          if (drag.from > drag.to && index >= drag.to && index < drag.from) shift = 1;
        }
        return (
          <DragRow
            key={item.id}
            index={index}
            count={items.length}
            rowHeight={rowHeight}
            shift={shift}
            dragging={drag !== null}
            lifted={drag?.from === index}
            travel={travel}
            name={nameOf(item)}
            onLift={() => {
              haptic('tap');
              lockScroll(true);
              travel.setValue(0);
              update({ from: index, to: index });
            }}
            onHover={(to) => {
              if (!current.current || current.current.to === to) return;
              haptic('select');
              update({ ...current.current, to });
            }}
            onDrop={end}
            onNudge={(by) => {
              const to = clamp(index + by, 0, items.length - 1);
              if (to !== index) onReorder(index, to);
            }}
          >
            {(handle) => renderRow(item, index, handle)}
          </DragRow>
        );
      })}
    </View>
  );
}

function DragRow({
  index,
  count,
  rowHeight,
  shift,
  dragging,
  lifted,
  travel,
  name,
  onLift,
  onHover,
  onDrop,
  onNudge,
  children,
}: {
  index: number;
  count: number;
  rowHeight: number;
  shift: number;
  dragging: boolean;
  lifted: boolean;
  travel: Animated.Value;
  name: string;
  onLift: () => void;
  onHover: (to: number) => void;
  onDrop: () => void;
  onNudge: (by: number) => void;
  children: (handle: ReactNode) => ReactNode;
}) {
  const t = useTheme();
  const [offset] = useState(() => new Animated.Value(0));

  // Neighbours glide aside during a drag, and snap home the moment the new order is committed.
  useEffect(() => {
    if (!dragging) {
      offset.setValue(0);
      return;
    }
    Animated.spring(offset, { toValue: shift * rowHeight, useNativeDriver: NATIVE_DRIVER, speed: 24, bounciness: 4 }).start();
  }, [shift, dragging, rowHeight, offset]);

  // The gesture handlers are created once, so they read the row's current position from here.
  const latest = useRef({ index, count, rowHeight, onLift, onHover, onDrop });
  useEffect(() => {
    latest.current = { index, count, rowHeight, onLift, onHover, onDrop };
  });

  // These handlers only run in response to touches, never while rendering, so reading the ref inside them is safe.
  /* eslint-disable react-hooks/refs */
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Hold on to the touch so the page behind doesn't start scrolling mid-drag.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => latest.current.onLift(),
      onPanResponderMove: (_event, gesture) => {
        const { index: i, count: n, rowHeight: h } = latest.current;
        travel.setValue(clamp(gesture.dy, -i * h, (n - 1 - i) * h));
        latest.current.onHover(clamp(i + Math.round(gesture.dy / h), 0, n - 1));
      },
      onPanResponderRelease: () => latest.current.onDrop(),
      onPanResponderTerminate: () => latest.current.onDrop(),
    }),
  );
  /* eslint-enable react-hooks/refs */

  const handle = (
    <View
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Reorder ${name}`}
      accessibilityHint="Drag up or down to change the seat order"
      accessibilityValue={{ text: `Seat ${index + 1} of ${count}` }}
      accessibilityActions={[
        { name: 'decrement', label: 'Move earlier' },
        { name: 'increment', label: 'Move later' },
      ]}
      onAccessibilityAction={(event) => onNudge(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
      hitSlop={8}
      style={styles.handle}
    >
      <Ionicons name="reorder-three" size={26} color={lifted ? t.accent : t.muted} />
    </View>
  );

  return (
    <Animated.View
      style={[
        { height: rowHeight, justifyContent: 'center', transform: [{ translateY: lifted ? travel : offset }] },
        lifted
          ? { zIndex: 2, elevation: 6, backgroundColor: t.card, borderRadius: 14, boxShadow: `0 8px 18px ${t.shadow}` }
          : { zIndex: 0 },
      ]}
    >
      {children(handle)}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  handle: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center', userSelect: 'none', cursor: 'pointer' },
});
