import { useState } from 'react';
import { View } from 'react-native';

import { ScoreTable } from '@/components/Scoreboard';
import { haptic } from '@/components/motion';
import { Avatar, Button, Card, Divider, Row, SectionLabel, Sheet, Stepper, Text, formatSigned, useSubmit } from '@/components/ui';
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
  const [editing, setEditing] = useState<number | null>(null);
  return (
    <>
      {finished ? null : (
        // Keyed so the steppers reset for each new round and phase.
        <WizardEntry key={`${round}-${phase}`} state={state} names={names} ids={ids} dealer={dealer} update={update} />
      )}
      <WizardHistory state={state} names={names} onEdit={setEditing} />
      {editing !== null ? (
        <WizardEdit
          key={editing}
          index={editing}
          state={state}
          names={names}
          ids={ids}
          update={update}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

/** Fixes the bids and tricks of a round that has already been scored. */
function WizardEdit({
  index,
  state,
  names,
  ids,
  update,
  onClose,
}: {
  index: number;
  state: WizardState;
  names: string[];
  ids: string[];
  update: Props['update'];
  onClose: () => void;
}) {
  const saved = state.rounds[index];
  const round = index + 1;
  const rules = state.rules ?? STANDARD_RULES.wizard;
  const [bids, setBids] = useState<number[]>(() => [...saved.bids]);
  const [tricks, setTricks] = useState<number[]>(() => [...(saved.tricks ?? names.map(() => 0))]);
  const bidSum = bids.reduce((a, b) => a + b, 0);
  const trickSum = tricks.reduce((a, b) => a + b, 0);
  const bidsBlocked = rules.noEvenBids && bidSum === round;
  const tricksOff = trickSum !== round;
  const setAt = (xs: number[], i: number, v: number) => xs.map((x, j) => (j === i ? v : x));

  const save = () => {
    haptic('success');
    update((s) => ({ ...s, rounds: s.rounds.map((r, i) => (i === index ? { bids, tricks } : r)) }));
    onClose();
  };

  return (
    <Sheet
      open
      title={`Edit round ${round}`}
      onClose={onClose}
      footer={
        <>
          <Text variant="small" tone={bidsBlocked || tricksOff ? 'danger' : 'muted'}>
            {tricksOff
              ? `${trickSum} of ${round} trick${round === 1 ? '' : 's'} assigned. Tricks must add up to the cards dealt.`
              : bidsBlocked
                ? 'House rule: bids can’t add up to the tricks available.'
                : `${bidSum} bid for ${round} trick${round === 1 ? '' : 's'}.`}
          </Text>
          <Button label="Save changes" disabled={bidsBlocked || tricksOff} onPress={save} />
          <Button label="Cancel" kind="ghost" compact onPress={onClose} />
        </>
      }
    >
      <Text variant="small" tone="muted">
        {round} card{round === 1 ? '' : 's'} each. Totals and later rounds update when you save.
      </Text>
      <View>
        {names.map((name, i) => (
          <View key={i}>
            {i > 0 ? <Divider /> : null}
            <View style={{ paddingVertical: space.sm, gap: space.xs }}>
              <Row>
                <Avatar id={ids[i]} name={name} size={30} />
                <Text variant="title" numberOfLines={1} style={{ flex: 1 }}>
                  {name}
                </Text>
                <Text variant="small" tone="muted">
                  {formatSigned(wizardRoundScore(bids[i], tricks[i], rules))}
                </Text>
              </Row>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="small" tone="muted">
                  Bid
                </Text>
                <Stepper label={`${name} bid`} value={bids[i]} min={0} max={round} onChange={(v) => setBids((xs) => setAt(xs, i, v))} />
              </Row>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="small" tone="muted">
                  Took
                </Text>
                <Stepper label={`${name} tricks`} value={tricks[i]} min={0} max={round} onChange={(v) => setTricks((xs) => setAt(xs, i, v))} />
              </Row>
            </View>
          </View>
        ))}
      </View>
    </Sheet>
  );
}

function WizardEntry({ state, names, ids, dealer, update }: Omit<Props, 'finished'>) {
  const n = names.length;
  const submit = useSubmit();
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
            <Button label="Lock in bids" disabled={bidsBlocked} onPress={() => submit(lockBids)} />
          </>
        ) : (
          <>
            <Text variant="small" tone={sum === round ? 'muted' : 'danger'}>
              {sum} of {round} trick{round === 1 ? '' : 's'} assigned.
              {sum === round ? '' : ' Tricks must add up to the cards dealt.'}
            </Text>
            <Button label="Score round" disabled={sum !== round} onPress={() => submit(scoreRound)} />
          </>
        )}
      </Card>
    </>
  );
}

function WizardHistory({ state, names, onEdit }: { state: WizardState; names: string[]; onEdit: (index: number) => void }) {
  const scored = state.rounds.filter((r) => r.tricks);
  if (scored.length === 0) return null;
  return (
    <>
      <SectionLabel>Rounds</SectionLabel>
      <Card>
        <ScoreTable
          names={names}
          // Scored rounds are always the leading ones, so a row's index is its round's index.
          onPressRow={onEdit}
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
          Small numbers show tricks taken / bid. Tap round to edit.
        </Text>
      </Card>
    </>
  );
}
