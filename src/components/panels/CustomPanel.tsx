import { useState } from 'react';
import { View } from 'react-native';

import { ScoreTable } from '@/components/Scoreboard';
import { haptic } from '@/components/motion';
import { Avatar, Button, Card, Chip, Divider, NumberField, Row, SectionLabel, Sheet, Text, formatSigned, toNumber, useSubmit } from '@/components/ui';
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
  const [editing, setEditing] = useState<number | null>(null);
  return (
    <>
      {finished ? null : (
        <CustomEntry key={state.rounds.length} state={state} names={names} ids={ids} update={update} />
      )}
      {editing !== null ? (
        <CustomEntry
          key={`edit-${editing}`}
          state={state}
          names={names}
          ids={ids}
          update={update}
          edit={{ index: editing, onClose: () => setEditing(null) }}
        />
      ) : null}
      {state.rounds.length > 0 ? (
        <>
          <SectionLabel>Rounds</SectionLabel>
          <Card>
            <ScoreTable
              names={names}
              onPressRow={setEditing}
              rows={state.rounds.map((scores, r) => ({
                label: String(r + 1),
                cells: scores.map((p) => ({
                  main: String(p),
                  tone: p < 0 ? ('danger' as const) : p === 0 ? ('muted' as const) : ('default' as const),
                })),
              }))}
            />
            <Text variant="small" tone="muted">
              Tap round to edit.
            </Text>
          </Card>
        </>
      ) : null}
    </>
  );
}

/** Enters a new round, or with `edit`, fixes a saved one in a sheet. */
function CustomEntry({
  state,
  names,
  ids,
  update,
  edit,
}: Omit<Props, 'finished'> & { edit?: { index: number; onClose: () => void } }) {
  const [values, setValues] = useState<string[]>(() =>
    edit ? state.rounds[edit.index].map(String) : names.map(() => ''),
  );
  const submit = useSubmit();
  const { end, quickAdds } = state.rules;
  const round = edit ? edit.index + 1 : state.rounds.length + 1;

  const set = (i: number, text: string) => setValues((xs) => xs.map((x, j) => (j === i ? text : x)));
  const bump = (i: number, by: number) => set(i, String(toNumber(values[i]) + by));
  const flip = (i: number) => set(i, String(-toNumber(values[i])));
  const save = () => {
    haptic('success');
    const scores = values.map(toNumber);
    if (edit) {
      update((s) => ({ ...s, rounds: s.rounds.map((r, i) => (i === edit.index ? scores : r)) }));
      edit.onClose();
      return;
    }
    update((s) => ({ ...s, rounds: [...s.rounds, scores] }));
  };

  const roundLabel = state.rules.roundLabels?.[round - 1];
  const fields = (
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
  );

  if (edit) {
    return (
      <Sheet
        open
        title={`Edit round ${round}`}
        onClose={edit.onClose}
        footer={
          <>
            <Button label="Save changes" onPress={save} />
            <Button label="Cancel" kind="ghost" compact onPress={edit.onClose} />
          </>
        }
      >
        <Text variant="small" tone="muted">
          {roundLabel ? `${roundLabel}. ` : ''}Totals update when you save.
        </Text>
        {fields}
      </Sheet>
    );
  }

  return (
    <>
      <SectionLabel>
        Round {round}
        {end.type === 'rounds' ? ` of ${end.value}` : ''}
        {roundLabel ? ` · ${roundLabel}` : ''}
      </SectionLabel>
      <Card>
        {fields}
        <Button label="Save round" onPress={() => submit(save)} />
      </Card>
    </>
  );
}
