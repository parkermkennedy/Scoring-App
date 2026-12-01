import { useState } from 'react';
import { View } from 'react-native';

import { ScoreTable } from '@/components/Scoreboard';
import { haptic } from '@/components/motion';
import { Avatar, Button, Card, Divider, Row, SectionLabel, Stepper, Text, formatSigned } from '@/components/ui';
import { STANDARD_RULES } from '@/lib/rules';
import { wizardProgress, wizardRoundScore, wizardTotalRounds } from '@/lib/scoring';
import { space } from '@/lib/theme';
import type { WizardState } from '@/lib/types';

type Props = {
  state: WizardState;
  names: string[];
  ids: string[];
  finished: boolean;
  /** Seat of the current dealer, or null if not tracked. */
  dealer: number | null;
  update: (fn: (s: WizardState) => WizardState) => void;
};

export function WizardPanel({ state, names, ids, finished, dealer, update }: Props) {
  const { round, phase } = wizardProgress(state);
  return (
    <>
      {finished ? null : (
        // Keyed so the steppers reset for each new round and phase.
        <WizardEntry key={`${round}-${phase}`} state={state} names={names} ids={ids} dealer={dealer} update={update} />
      )}
      <WizardHistory state={state} names={names} />
    </>
  );
}

function WizardEntry({ state, names, ids, dealer, update }: Omit<Props, 'finished'>) {
  const n = names.length;
  const { round, phase } = wizardProgress(state);
  const total = wizardTotalRounds(n);
  const bids = phase === 'tricks' ? state.rounds[round - 1].bids : null;
  const [values, setValues] = useState<number[]>(() => names.map(() => 0));
  const sum = values.reduce((a, b) => a + b, 0);
  const set = (i: number, v: number) => setValues((xs) => xs.map((x, j) => (j === i ? v : x)));

  const lockBids = () => {
    haptic('tap');
    update((s) => ({ ...s, rounds: [...s.rounds, { bids: values, tricks: null }] }));
  };
  const scoreRound = () => {
    haptic('success');
    update((s) => ({
      ...s,
      rounds: s.rounds.map((r, i) => (i === round - 1 ? { ...r, tricks: values } : r)),
    }));
  };

  const rules = state.rules ?? STANDARD_RULES.wizard;
  // House rule: someone has to be wrong, so the bids may not add up to the tricks on offer.
  const bidsBlocked = rules.noEvenBids && sum === round;
  const bidNote = bidsBlocked
    ? 'House rule: bids can’t add up to the tricks available. Someone must change their bid.'
    : sum === round
      ? 'Bids match the tricks available.'
      : sum > round
        ? `Overbid by ${sum - round}.`
        : `Underbid by ${round - sum}.`;

  return (
    <>
      <SectionLabel>
        Round {round} of {total} · {round} card{round === 1 ? '' : 's'} each
      </SectionLabel>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="title">{phase === 'bid' ? 'Enter bids' : 'Enter tricks taken'}</Text>
          {dealer !== null ? (
            <Text variant="small" tone="muted">
              {names[dealer]} deals
            </Text>
          ) : null}
        </Row>
        <View>
          {names.map((name, i) => (
            <View key={i}>
              {i > 0 ? <Divider /> : null}
              <Row style={{ justifyContent: 'space-between', paddingVertical: space.sm }}>
                <Avatar id={ids[i]} name={name} size={30} />
                <View style={{ flex: 1 }}>
                  <Text variant="title" numberOfLines={1}>
                    {name}
                  </Text>
                  {bids ? (
                    <Text variant="small" tone="muted">
                      Bid {bids[i]}
                      {'  →  '}
                      {formatSigned(wizardRoundScore(bids[i], values[i], rules))}
                    </Text>
                  ) : null}
                </View>
                <Stepper
                  label={`${name} ${phase === 'bid' ? 'bid' : 'tricks'}`}
                  value={values[i]}
                  min={0}
                  max={round}
                  onChange={(v) => set(i, v)}
                />
              </Row>
            </View>
          ))}
        </View>
        {phase === 'bid' ? (
          <>
            <Text variant="small" tone={bidsBlocked ? 'danger' : 'muted'}>
              {sum} bid for {round} trick{round === 1 ? '' : 's'}. {bidNote}
            </Text>
            <Button label="Lock in bids" disabled={bidsBlocked} onPress={lockBids} />
          </>
        ) : (
          <>
            <Text variant="small" tone={sum === round ? 'muted' : 'danger'}>
              {sum} of {round} trick{round === 1 ? '' : 's'} assigned.
              {sum === round ? '' : ' Tricks must add up to the cards dealt.'}
            </Text>
            <Button label="Score round" disabled={sum !== round} onPress={scoreRound} />
          </>
        )}
      </Card>
    </>
  );
}

function WizardHistory({ state, names }: { state: WizardState; names: string[] }) {
  const scored = state.rounds.filter((r) => r.tricks);
  if (scored.length === 0) return null;
  return (
    <>
      <SectionLabel>Rounds</SectionLabel>
      <Card>
        <ScoreTable
          names={names}
          rows={scored.map((r, idx) => ({
            label: String(idx + 1),
            cells: r.bids.map((bid, i) => {
              const took = r.tricks![i];
              const points = wizardRoundScore(bid, took, state.rules);
              return {
                main: formatSigned(points),
                sub: `${took}/${bid}`,
                tone: points < 0 ? ('danger' as const) : ('default' as const),
              };
            }),
          }))}
        />
        <Text variant="small" tone="muted">
          Small numbers show tricks taken / bid.
        </Text>
      </Card>
    </>
  );
}
