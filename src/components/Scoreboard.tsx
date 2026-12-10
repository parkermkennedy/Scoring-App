import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useTextScale } from '@/lib/prefs';
import { font, radius, space, useTheme } from '@/lib/theme';

import { CountUp, PressableScale, haptic } from './motion';
import { Avatar, AvatarStack, DealerPuck, Text } from './ui';

/** Totals laid out like cards on the table, one per player or partnership. Leaders are ringed in gold; winners get a trophy. */
export function Scoreboard({
  players,
  sides,
  totals,
  leaders,
  finished,
  notes,
  dealer,
}: {
  players: { id: string; name: string }[];
  /** Seats that score together: one seat each, or two partnerships. */
  sides: number[][];
  totals: number[];
  leaders: number[];
  finished: boolean;
  /** Optional small line under each total, e.g. "skunked" or "3 bags". Indexed like `sides`. */
  notes?: (string | null)[];
  /** Seat index of the current dealer, if this game tracks one. */
  dealer: number | null;
}) {
  const t = useTheme();
  const anyScore = totals.some((x) => x !== 0);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {sides.map((seats, i) => {
        const members = seats.map((seat) => players[seat]);
        const label = members.map((p) => p.name).join(' & ');
        const total = totals[seats[0]];
        const lead = anyScore && leaders.includes(seats[0]);
        const won = finished && lead;
        // Partnership tiles leave the marker to the dealer row below, where there is room for it.
        const deals = !finished && seats.length === 1 && seats[0] === dealer;
        return (
          <View
            key={i}
            accessible
            accessibilityLabel={`${label}: ${total}${won ? ', winner' : lead ? ', leading' : ''}${deals ? ', dealer' : ''}`}
            style={{
              flexGrow: 1,
              flexBasis: sides.length > 4 ? '30%' : '40%',
              backgroundColor: won ? t.goldSoft : t.card,
              borderColor: lead ? t.goldBright : 'transparent',
              borderWidth: 2,
              borderRadius: radius.lg,
              paddingVertical: space.md,
              paddingHorizontal: space.md,
              gap: space.xs,
              boxShadow: '0 3px 8px rgba(0,0,0,0.18)',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {members.length > 1 ? (
                <AvatarStack players={members} size={22} ring={won ? t.goldSoft : t.card} />
              ) : (
                <Avatar id={members[0].id} name={members[0].name} size={22} />
              )}
              <Text variant="small" tone="muted" numberOfLines={2} style={{ flex: 1, fontWeight: '700' }}>
                {label}
              </Text>
              {won ? <Ionicons name="trophy" size={16} color={t.gold} /> : deals ? <DealerPuck size={20} /> : null}
            </View>
            <CountUp value={total} style={{ color: t.text, fontSize: 32, lineHeight: 36, fontFamily: font.display, fontVariant: ['tabular-nums'] }} />
            {notes?.[i] ? (
              <Text variant="small" tone="muted">
                {notes[i]}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Shows who deals and lets the user hand the deal to someone else. Sits on the felt panel. */
export function DealerBar({
  players,
  dealer,
  onPick,
  onNext,
}: {
  players: { id: string; name: string }[];
  dealer: number;
  onPick: (seat: number) => void;
  /** Present for games with no rounds to count, where the deal is passed on by hand. */
  onNext?: () => void;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="label" tone="onFeltMuted">
          Dealer · tap to change
        </Text>
        {onNext ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Pass the deal to the next player"
            onPress={() => {
              haptic('select');
              onNext();
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: space.sm, borderRadius: radius.pill, backgroundColor: t.feltLine }}
          >
            <Ionicons name="arrow-forward" size={14} color={t.onFelt} />
            <Text variant="small" tone="onFelt" style={{ fontWeight: '700' }}>
              Next deal
            </Text>
          </PressableScale>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {players.map((p, i) => {
          const active = i === dealer;
          return (
            <PressableScale
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={active ? `${p.name} is dealing` : `Make ${p.name} the dealer`}
              accessibilityState={{ selected: active }}
              scaleTo={0.92}
              onPress={() => {
                if (active) return;
                haptic('select');
                onPick(i);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                minHeight: 36,
                paddingLeft: 5,
                paddingRight: space.md,
                borderRadius: radius.pill,
                backgroundColor: active ? t.card : t.feltLine,
              }}
            >
              {active ? <DealerPuck size={24} /> : <Avatar id={p.id} name={p.name} size={24} />}
              <Text variant="small" numberOfLines={1} style={{ fontWeight: '700', color: active ? t.text : t.onFelt }}>
                {p.name}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

export type TableCell = { main: string; sub?: string; tone?: 'default' | 'muted' | 'accent' | 'danger' };

/** Round-by-round history. Scrolls sideways when there are more players than fit. */
export function ScoreTable({
  names,
  rows,
  labelHeader = 'Rd',
  onPressRow,
}: {
  names: string[];
  rows: { label: string; cells: TableCell[] }[];
  labelHeader?: string;
  /** Makes each row a button, e.g. to fix a past round. Gets the row's index. */
  onPressRow?: (index: number) => void;
}) {
  const t = useTheme();
  const scale = useTextScale();
  const cell = { flex: 1, minWidth: 64, alignItems: 'flex-end' as const, paddingHorizontal: space.sm };
  const labelCell = { width: 40 * scale };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', paddingBottom: space.sm }}>
          <View style={labelCell}>
            <Text variant="label" tone="muted">
              {labelHeader}
            </Text>
          </View>
          {names.map((n, i) => (
            <View key={i} style={cell}>
              <Text variant="small" tone="muted" numberOfLines={1} style={{ fontWeight: '600' }}>
                {n}
              </Text>
            </View>
          ))}
        </View>
        {rows.map((row, r) => (
          <Pressable
            key={r}
            disabled={!onPressRow}
            accessibilityRole={onPressRow ? 'button' : undefined}
            accessibilityLabel={onPressRow ? `Edit ${labelHeader === 'Rd' ? 'round' : labelHeader.toLowerCase()} ${row.label}` : undefined}
            onPress={() => {
              haptic('select');
              onPressRow?.(r);
            }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: space.sm,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: t.border,
              backgroundColor: pressed ? t.sunken : 'transparent',
            })}
          >
            <View style={labelCell}>
              <Text variant="small" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                {row.label}
              </Text>
            </View>
            {row.cells.map((c, i) => (
              <View key={i} style={cell}>
                <Text tone={c.tone ?? 'default'} style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                  {c.main}
                </Text>
                {c.sub ? (
                  <Text variant="small" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                    {c.sub}
                  </Text>
                ) : null}
              </View>
            ))}
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
