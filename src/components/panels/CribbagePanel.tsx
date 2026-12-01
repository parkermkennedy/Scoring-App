import { useState } from 'react';
import { View } from 'react-native';

import { GrowBar } from '@/components/motion';
import { Avatar, Button, Card, Chip, Divider, NumberField, Row, SectionLabel, Text, toNumber } from '@/components/ui';
import { cribbageTotals } from '@/lib/scoring';
import { space, useTheme } from '@/lib/theme';
import type { CribbageState } from '@/lib/types';

// Twelve values fill two even rows of six on a phone.
const QUICK_PEGS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 20];

type Props = {
  state: CribbageState;
  names: string[];
  ids: string[];
  finished: boolean;
  update: (fn: (s: CribbageState) => CribbageState) => void;
};

export function CribbagePanel({ state, names, ids, finished, update }: Props) {
  const t = useTheme();
  const totals = cribbageTotals(state, names.length);
  const recent = state.pegs.map((p, index) => ({ ...p, index })).slice(-8).reverse();

  const peg = (player: number, points: number) => {
    if (points <= 0) return;
    update((s) => ({ ...s, pegs: [...s.pegs, { player, points }] }));
  };

  return (
    <>
      {finished ? null : (
        <>
          {names.map((name, i) => (
            <Card key={i}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Avatar id={ids[i]} name={name} size={30} />
                <Text variant="title" numberOfLines={1} style={{ flex: 1 }}>
                  {name}
                </Text>
                <Text variant="small" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                  {state.target - totals[i]} to go
                </Text>
              </Row>
              <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: state.target, now: totals[i] }}>
                <GrowBar fraction={totals[i] / state.target} color={t.accent} track={t.sunken} height={10} />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {QUICK_PEGS.map((p) => (
                  <Chip key={p} label={`+${p}`} onPress={() => peg(i, p)} />
                ))}
              </View>
              <CustomPeg name={name} onPeg={(points) => peg(i, points)} />
            </Card>
          ))}
        </>
      )}

      {recent.length > 0 ? (
        <>
          <SectionLabel>Recent pegs</SectionLabel>
          <Card style={{ gap: 0, paddingVertical: space.xs }}>
            {recent.map((p, i) => (
              <View key={p.index}>
                {i > 0 ? <Divider /> : null}
                <Row style={{ justifyContent: 'space-between', paddingVertical: space.sm }}>
                  <Avatar id={ids[p.player]} name={names[p.player]} size={24} />
                  <Text numberOfLines={1} style={{ flex: 1 }}>
                    {names[p.player]}
                  </Text>
                  <Text style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>+{p.points}</Text>
                </Row>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </>
  );
}

function CustomPeg({ name, onPeg }: { name: string; onPeg: (points: number) => void }) {
  const [text, setText] = useState('');
  const points = toNumber(text);
  return (
    <Row>
      <Text tone="muted" style={{ flex: 1 }}>
        Other amount
      </Text>
      <NumberField label={`Points to peg for ${name}`} value={text} onChangeText={setText} />
      <Button
        label="Peg"
        kind="secondary"
        compact
        disabled={points <= 0 || points > 29}
        onPress={() => {
          onPeg(points);
          setText('');
        }}
        style={{ minHeight: 44 }}
      />
    </Row>
  );
}
