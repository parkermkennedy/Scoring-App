import { useState } from 'react';
import { Switch, View } from 'react-native';

import { haptic } from '@/components/motion';
import { AvatarStack, Button, Card, Divider, Row, SectionLabel, Segmented, Stepper, Text } from '@/components/ui';
import { STANDARD_RULES } from '@/lib/rules';
import { EUCHRE_TRICKS, PARTNERSHIPS, euchreHandResult } from '@/lib/scoring';
import { space, useTheme } from '@/lib/theme';
import type { EuchreHand, EuchreState } from '@/lib/types';

type Props = {
  state: EuchreState;
  names: string[];
  ids: string[];
  finished: boolean;
  update: (fn: (s: EuchreState) => EuchreState) => void;
};

const teamName = (names: string[], team: number) => PARTNERSHIPS[team].map((seat) => names[seat]).join(' & ');

export function EuchrePanel({ state, names, ids, finished, update }: Props) {
  const t = useTheme();
  const rules = state.rules ?? STANDARD_RULES.euchre;
  return (
    <>
      {finished ? null : <EuchreEntry key={state.hands.length} state={state} names={names} ids={ids} update={update} />}

      {state.hands.length > 0 ? (
        <>
          <SectionLabel>Hands</SectionLabel>
          <Card style={{ gap: 0, paddingVertical: space.xs }}>
            {state.hands.map((hand, i) => {
              const r = euchreHandResult(hand, rules);
              const members = PARTNERSHIPS[r.team].map((seat) => ({ id: ids[seat], name: names[seat] }));
              return (
                <View key={i}>
                  {i > 0 ? <Divider /> : null}
                  <Row style={{ paddingVertical: space.sm }}>
                    <Text variant="small" tone="muted" style={{ width: 24, fontVariant: ['tabular-nums'] }}>
                      {i + 1}
                    </Text>
                    <AvatarStack players={members} size={26} ring={t.card} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ fontWeight: '600' }}>
                        {teamName(names, r.team)}
                      </Text>
                      <Text variant="small" tone="muted" numberOfLines={1}>
                        {r.team === hand.makers
                          ? `${r.label} · took ${hand.tricks}`
                          : `Euchred ${teamName(names, hand.makers)}`}
                      </Text>
                    </View>
                    <Text style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>+{r.points}</Text>
                  </Row>
                </View>
              );
            })}
          </Card>
        </>
      ) : null}
    </>
  );
}

function EuchreEntry({ state, names, update }: Omit<Props, 'finished'>) {
  const t = useTheme();
  const rules = state.rules ?? STANDARD_RULES.euchre;
  const [makers, setMakers] = useState<'0' | '1'>('0');
  const [alone, setAlone] = useState(false);
  const [tricks, setTricks] = useState(3);

  const hand: EuchreHand = { makers: Number(makers), alone, tricks };
  const result = euchreHandResult(hand, rules);

  return (
    <>
      <SectionLabel>Hand {state.hands.length + 1}</SectionLabel>
      <Card>
        <Text variant="small" tone="muted">
          Who called trump?
        </Text>
        <Segmented
          options={[
            { label: teamName(names, 0), value: '0' },
            { label: teamName(names, 1), value: '1' },
          ]}
          value={makers}
          onChange={setMakers}
        />
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontWeight: '600' }}>Went alone</Text>
            <Text variant="small" tone="muted">
              The caller played without their partner
            </Text>
          </View>
          <Switch
            accessibilityLabel="Went alone"
            value={alone}
            onValueChange={(next) => {
              haptic('select');
              setAlone(next);
            }}
            trackColor={{ true: t.accent, false: t.sunken }}
          />
        </Row>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ flex: 1, fontWeight: '600' }}>Tricks they took</Text>
          <Stepper label="tricks the callers took" value={tricks} min={0} max={EUCHRE_TRICKS} onChange={setTricks} />
        </Row>
        <Text variant="small" tone="muted">
          {result.team === hand.makers
            ? `${result.label}: ${teamName(names, result.team)} score ${result.points}.`
            : `Euchred: ${teamName(names, result.team)} score ${result.points}.`}
        </Text>
        <Button
          label="Score hand"
          onPress={() => {
            haptic('success');
            update((s) => ({ ...s, hands: [...s.hands, hand] }));
          }}
        />
      </Card>
    </>
  );
}
