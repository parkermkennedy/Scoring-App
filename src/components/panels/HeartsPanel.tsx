import { useState } from 'react';
import { View } from 'react-native';

import { ScoreTable } from '@/components/Scoreboard';
import { haptic } from '@/components/motion';
import { Avatar, Button, Card, Chip, Divider, NumberField, Row, SectionLabel, Text, toNumber } from '@/components/ui';
import { STANDARD_RULES } from '@/lib/rules';
import { HEARTS_ROUND_POINTS, heartsMoonShooter, heartsRoundScores, heartsRoundValid } from '@/lib/scoring';
import { space } from '@/lib/theme';
import type { HeartsState } from '@/lib/types';

type Props = {
  state: HeartsState;
  names: string[];
  ids: string[];
  finished: boolean;
  update: (fn: (s: HeartsState) => HeartsState) => void;
};

export function HeartsPanel({ state, names, ids, finished, update }: Props) {
  const rules = state.rules ?? STANDARD_RULES.hearts;
  return (
    <>
      {finished ? null : (
        <HeartsEntry key={state.rounds.length} state={state} names={names} ids={ids} update={update} />
      )}
      {state.rounds.length > 0 ? (
        <>
          <SectionLabel>Rounds</SectionLabel>
          <Card>
            <ScoreTable
              names={names}
              rows={state.rounds.map((taken, r) => {
                const shooter = heartsMoonShooter(taken);
                const jack = state.jacks?.[r] ?? null;
                return {
                  label: String(r + 1),
                  cells: heartsRoundScores(taken, rules, jack).map((p, i) => ({
                    main: String(p),
                    sub: [i === shooter ? 'moon' : null, rules.jackOfDiamonds && i === jack ? 'J♦' : null]
                      .filter(Boolean)
                      .join(' · ') || undefined,
                    tone: i === shooter ? ('accent' as const) : p === 0 ? ('muted' as const) : ('default' as const),
                  })),
                };
              })}
            />
          </Card>
        </>
      ) : null}
    </>
  );
}

function HeartsEntry({ state, names, ids, update }: Omit<Props, 'finished'>) {
  const rules = state.rules ?? STANDARD_RULES.hearts;
  const [values, setValues] = useState<string[]>(() => names.map(() => ''));
  const [jack, setJack] = useState<number | null>(null);
  const taken = values.map(toNumber);
  const sum = taken.reduce((a, b) => a + b, 0);
  const left = HEARTS_ROUND_POINTS - sum;
  const pointsValid = heartsRoundValid(taken);
  const jackMissing = rules.jackOfDiamonds && jack === null;
  const shooter = pointsValid ? heartsMoonShooter(taken) : -1;

  const set = (i: number, text: string) => setValues((xs) => xs.map((x, j) => (j === i ? text : x)));
  const giveRest = (i: number) => set(i, String(taken[i] + left));
  const moon = (i: number) => setValues(names.map((_, j) => (j === i ? String(HEARTS_ROUND_POINTS) : '0')));
  const save = () => {
    haptic('success');
    update((s) => ({
      ...s,
      rounds: [...s.rounds, taken],
      // Padded so the entry lines up with its round even in games started before this rule existed.
      jacks: [...Array.from({ length: s.rounds.length }, (_, r) => s.jacks?.[r] ?? null), rules.jackOfDiamonds ? jack : null],
    }));
  };

  const status =
    shooter >= 0
      ? rules.moon === 'add'
        ? `${names[shooter]} shot the moon: everyone else takes 26.`
        : `${names[shooter]} shot the moon: 26 comes off their score.`
      : left === 0
        ? jackMissing
          ? 'All 26 points assigned. Now pick who took the jack of diamonds.'
          : 'All 26 points assigned.'
        : left > 0
          ? `${left} of 26 points left to assign.`
          : `${-left} too many. A round is 26 points.`;

  return (
    <>
      <SectionLabel>Round {state.rounds.length + 1} · points taken</SectionLabel>
      <Card>
        <View>
          {names.map((name, i) => (
            <View key={i}>
              {i > 0 ? <Divider /> : null}
              <Row style={{ paddingVertical: space.sm }}>
                <Avatar id={ids[i]} name={name} size={30} />
                <Text variant="title" numberOfLines={1} style={{ flex: 1 }}>
                  {name}
                </Text>
                {left > 0 && sum > 0 ? <Chip label={`+${left}`} onPress={() => giveRest(i)} /> : null}
                <NumberField label={`${name} points taken`} value={values[i]} onChangeText={(v) => set(i, v)} />
              </Row>
            </View>
          ))}
        </View>

        {rules.jackOfDiamonds ? (
          <>
            <Divider />
            <Text variant="small" tone="muted">
              Who took the jack of diamonds? (10 off their score)
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {names.map((name, i) => (
                <Chip
                  key={i}
                  label={name}
                  accessibilityLabel={`${name} took the jack of diamonds`}
                  leading={<Avatar id={ids[i]} name={name} size={26} />}
                  selected={jack === i}
                  onPress={() => setJack(i)}
                />
              ))}
            </View>
          </>
        ) : null}

        <Text variant="small" tone={left < 0 ? 'danger' : 'muted'}>
          {status}
        </Text>
        <Button label="Score round" disabled={!pointsValid || jackMissing} onPress={save} />
        <Divider />
        <Text variant="small" tone="muted">
          Shot the moon?
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {names.map((name, i) => (
            <Chip
              key={i}
              label={name}
              leading={<Avatar id={ids[i]} name={name} size={26} />}
              selected={shooter === i}
              onPress={() => moon(i)}
            />
          ))}
        </View>
      </Card>
    </>
  );
}
