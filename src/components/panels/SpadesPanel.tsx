import { useState } from 'react';
import { View } from 'react-native';

import { ScoreTable } from '@/components/Scoreboard';
import { haptic } from '@/components/motion';
import { Avatar, Button, Card, Chip, Divider, Row, SectionLabel, Stepper, Text, formatSigned } from '@/components/ui';
import { STANDARD_RULES } from '@/lib/rules';
import { PARTNERSHIPS, SPADES_TRICKS, spadesProgress, spadesScore, spadesTeamHand, teamOfSeat } from '@/lib/scoring';
import { space } from '@/lib/theme';
import type { SpadesState } from '@/lib/types';

type Props = {
  state: SpadesState;
  names: string[];
  ids: string[];
  finished: boolean;
  /** Seat of the current dealer, or null if not tracked. */
  dealer: number | null;
  update: (fn: (s: SpadesState) => SpadesState) => void;
};

const teamName = (names: string[], team: number) => PARTNERSHIPS[team].map((seat) => names[seat]).join(' & ');

export function SpadesPanel({ state, names, ids, finished, dealer, update }: Props) {
  const { hand, phase } = spadesProgress(state);
  return (
    <>
      {finished ? null : (
        // Keyed so the steppers reset for each new hand and phase.
        <SpadesEntry key={`${hand}-${phase}`} state={state} names={names} ids={ids} dealer={dealer} update={update} />
      )}
      <SpadesHistory state={state} names={names} />
    </>
  );
}

function SpadesEntry({ state, names, ids, dealer, update }: Omit<Props, 'finished'>) {
  const rules = state.rules ?? STANDARD_RULES.spades;
  const { hand, phase } = spadesProgress(state);
  const locked = phase === 'tricks' ? state.rounds[hand - 1] : null;
  const [values, setValues] = useState<number[]>(() => names.map(() => (phase === 'bid' ? 1 : 0)));
  const [blind, setBlind] = useState<boolean[]>(() => names.map(() => false));
  const sum = values.reduce((a, b) => a + b, 0);
  const set = (i: number, v: number) => setValues((xs) => xs.map((x, j) => (j === i ? v : x)));

  const lockBids = () => {
    haptic('tap');
    // A blind flag only means something on a nil bid.
    update((s) => ({ ...s, rounds: [...s.rounds, { bids: values, blind: blind.map((b, i) => b && values[i] === 0), tricks: null }] }));
  };
  const scoreHand = () => {
    haptic('success');
    update((s) => ({ ...s, rounds: s.rounds.map((r, i) => (i === hand - 1 ? { ...r, tricks: values } : r)) }));
  };

  const teamBid = (team: number) => PARTNERSHIPS[team].reduce((total, seat) => total + values[seat], 0);
  // Live preview of the hand while tricks are being entered.
  const preview = locked && sum === SPADES_TRICKS ? [0, 1].map((team) => spadesTeamHand({ ...locked, tricks: values }, team, rules)) : null;

  return (
    <>
      <SectionLabel>Hand {hand} · 13 tricks</SectionLabel>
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
          {names.map((name, i) => {
            const nil = phase === 'bid' ? values[i] === 0 : locked!.bids[i] === 0;
            return (
              <View key={i}>
                {i > 0 ? <Divider /> : null}
                <Row style={{ justifyContent: 'space-between', paddingVertical: space.sm }}>
                  <Avatar id={ids[i]} name={name} size={30} />
                  <View style={{ flex: 1 }}>
                    <Text variant="title" numberOfLines={1}>
                      {name}
                    </Text>
                    <Text variant="small" tone="muted" numberOfLines={1}>
                      {locked
                        ? `Bid ${locked.bids[i] === 0 ? (locked.blind[i] ? 'blind nil' : 'nil') : locked.bids[i]}`
                        : nil
                          ? blind[i]
                            ? 'Blind nil'
                            : 'Nil'
                          : `with ${names[PARTNERSHIPS[teamOfSeat(i)].find((seat) => seat !== i)!]}`}
                    </Text>
                  </View>
                  {phase === 'bid' && nil && rules.allowBlindNil ? (
                    <Chip
                      label="Blind"
                      accessibilityLabel={`${name} bids blind nil`}
                      selected={blind[i]}
                      onPress={() => setBlind((xs) => xs.map((x, j) => (j === i ? !x : x)))}
                    />
                  ) : null}
                  <Stepper
                    label={`${name} ${phase === 'bid' ? 'bid' : 'tricks'}`}
                    value={values[i]}
                    min={0}
                    max={SPADES_TRICKS}
                    onChange={(v) => set(i, v)}
                  />
                </Row>
              </View>
            );
          })}
        </View>
        {phase === 'bid' ? (
          <>
            <Text variant="small" tone="muted">
              {teamName(names, 0)} bid {teamBid(0)} · {teamName(names, 1)} bid {teamBid(1)}. A bid of 0 is nil.
            </Text>
            <Button label="Lock in bids" onPress={lockBids} />
          </>
        ) : (
          <>
            <Text variant="small" tone={sum === SPADES_TRICKS ? 'muted' : 'danger'}>
              {preview
                ? preview.map((t, team) => `${teamName(names, team)} ${formatSigned(t.points)}`).join(' · ')
                : `${sum} of ${SPADES_TRICKS} tricks assigned. Tricks must add up to 13.`}
            </Text>
            <Button label="Score hand" disabled={sum !== SPADES_TRICKS} onPress={scoreHand} />
          </>
        )}
      </Card>
    </>
  );
}

function SpadesHistory({ state, names }: { state: SpadesState; names: string[] }) {
  const { hands } = spadesScore(state);
  const rules = state.rules ?? STANDARD_RULES.spades;
  if (hands.length === 0) return null;
  return (
    <>
      <SectionLabel>Hands</SectionLabel>
      <Card>
        <ScoreTable
          labelHeader="Hand"
          names={[0, 1].map((team) => teamName(names, team))}
          rows={hands.map((h, i) => ({
            label: String(i + 1),
            cells: h.teams.map((t, team) => {
              const points = t.points - (h.penalised[team] ? rules.bagPenalty : 0);
              const notes = [
                t.bid > 0 ? `${t.tricks}/${t.bid}` : null,
                ...t.nils.map((n) => `${n.blind ? 'blind nil' : 'nil'} ${n.made ? 'made' : 'failed'}`),
                h.penalised[team] ? `bags −${rules.bagPenalty}` : null,
              ].filter(Boolean);
              return {
                main: formatSigned(points),
                sub: notes.join(' · '),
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
