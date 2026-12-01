import { useState } from 'react';
import { View } from 'react-native';

import { ScoreTable } from '@/components/Scoreboard';
import { haptic } from '@/components/motion';
import { Avatar, Button, Card, Chip, Divider, NumberField, Row, SectionLabel, Text, formatSigned, toNumber } from '@/components/ui';
import { space } from '@/lib/theme';
import type { CustomState } from '@/lib/types';

type Props = {
  state: CustomState;
  names: string[];
  ids: string[];
  finished: boolean;
  update: (fn: (s: CustomState) => CustomState) => void;
};

export function CustomPanel({ state, names, ids, finished, update }: Props) {
  return (
    <>
      {finished ? null : (
        <CustomEntry key={state.rounds.length} state={state} names={names} ids={ids} update={update} />
      )}
      {state.rounds.length > 0 ? (
        <>
          <SectionLabel>Rounds</SectionLabel>
          <Card>
            <ScoreTable
              names={names}
              rows={state.rounds.map((scores, r) => ({
                label: String(r + 1),
                cells: scores.map((p) => ({
                  main: String(p),
                  tone: p < 0 ? ('danger' as const) : p === 0 ? ('muted' as const) : ('default' as const),
                })),
              }))}
            />
          </Card>
        </>
      ) : null}
    </>
  );
}

function CustomEntry({ state, names, ids, update }: Omit<Props, 'finished'>) {
  const [values, setValues] = useState<string[]>(() => names.map(() => ''));
  const { end, quickAdds } = state.rules;
  const round = state.rounds.length + 1;

  const set = (i: number, text: string) => setValues((xs) => xs.map((x, j) => (j === i ? text : x)));
  const bump = (i: number, by: number) => set(i, String(toNumber(values[i]) + by));
  const flip = (i: number) => set(i, String(-toNumber(values[i])));
  const save = () => {
    haptic('success');
    update((s) => ({ ...s, rounds: [...s.rounds, values.map(toNumber)] }));
  };

  return (
    <>
      <SectionLabel>
        Round {round}
        {end.type === 'rounds' ? ` of ${end.value}` : ''}
        {state.rules.roundLabels?.[round - 1] ? ` · ${state.rules.roundLabels[round - 1]}` : ''}
      </SectionLabel>
      <Card>
        <View>
          {names.map((name, i) => (
            <View key={i}>
              {i > 0 ? <Divider /> : null}
              <View style={{ paddingVertical: space.sm, gap: space.sm }}>
                <Row>
                  <Avatar id={ids[i]} name={name} size={30} />
                  <Text variant="title" numberOfLines={1} style={{ flex: 1 }}>
                    {name}
                  </Text>
                  <Chip label={'\u00b1'} accessibilityLabel={`Make ${name}'s score negative or positive`} onPress={() => flip(i)} />
                  <NumberField
                    label={`${name} score this round`}
                    value={values[i]}
                    onChangeText={(v) => set(i, v)}
                    allowNegative
                  />
                </Row>
                {quickAdds.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                    {quickAdds.map((q) => (
                      <Chip key={q} label={formatSigned(q)} onPress={() => bump(i, q)} />
                    ))}
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </View>
        <Button label="Save round" onPress={save} />
      </Card>
    </>
  );
}
