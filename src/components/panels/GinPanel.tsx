import { useState } from 'react';
import { View } from 'react-native';

import { haptic } from '@/components/motion';
import { Avatar, Button, Card, Divider, NumberField, Row, SectionLabel, Segmented, Text, toNumber } from '@/components/ui';
import { STANDARD_RULES } from '@/lib/rules';
import { ginBreakdown, ginHandResult } from '@/lib/scoring';
import { space } from '@/lib/theme';
import type { GinHand, GinHandType, GinState } from '@/lib/types';

type Props = {
  state: GinState;
  names: string[];
  ids: string[];
  finished: boolean;
  update: (fn: (s: GinState) => GinState) => void;
};

export function GinPanel({ state, names, ids, finished, update }: Props) {
  const breakdown = ginBreakdown(state);
  return (
    <>
      {finished ? null : <GinEntry key={state.hands.length} state={state} names={names} ids={ids} update={update} />}

      {breakdown.reachedTarget ? (
        <>
          <SectionLabel>Final score</SectionLabel>
          <Card style={{ gap: space.sm }}>
            <BreakdownRow label="" values={names} header />
            <Divider />
            <BreakdownRow label="Hands" values={breakdown.base} />
            <BreakdownRow label="Boxes" values={breakdown.boxBonus} />
            <BreakdownRow label="Game bonus" values={breakdown.gameBonus} />
            <Divider />
            <BreakdownRow label="Total" values={breakdown.final} bold />
          </Card>
        </>
      ) : null}

      {state.hands.length > 0 ? (
        <>
          <SectionLabel>Hands</SectionLabel>
          <Card style={{ gap: 0, paddingVertical: space.xs }}>
            {state.hands.map((hand, i) => {
              const r = ginHandResult(hand, state.rules);
              return (
                <View key={i}>
                  {i > 0 ? <Divider /> : null}
                  <Row style={{ paddingVertical: space.sm }}>
                    <Text variant="small" tone="muted" style={{ width: 24, fontVariant: ['tabular-nums'] }}>
                      {i + 1}
                    </Text>
                    <Avatar id={ids[r.winner]} name={names[r.winner]} size={28} />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ fontWeight: '600' }}>
                        {names[r.winner]}
                      </Text>
                      <Text variant="small" tone="muted">
                        {r.label}
                        {r.undercut ? ` of ${names[hand.knocker]}` : ''}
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

function BreakdownRow({
  label,
  values,
  header,
  bold,
}: {
  label: string;
  values: (string | number)[];
  header?: boolean;
  bold?: boolean;
}) {
  return (
    <Row>
      <Text tone="muted" style={{ flex: 1 }}>
        {label}
      </Text>
      {values.map((v, i) => (
        <Text
          key={i}
          variant={header ? 'small' : 'body'}
          tone={header ? 'muted' : 'default'}
          numberOfLines={1}
          style={{ width: 84, textAlign: 'right', fontWeight: bold || header ? '700' : '400', fontVariant: ['tabular-nums'] }}
        >
          {v}
        </Text>
      ))}
    </Row>
  );
}

function GinEntry({ state, names, update }: Omit<Props, 'finished'>) {
  const rules = state.rules ?? STANDARD_RULES.gin;
  const [knocker, setKnocker] = useState<'0' | '1'>('0');
  const [type, setType] = useState<GinHandType>('knock');
  const [knockerText, setKnockerText] = useState('');
  const [opponentText, setOpponentText] = useState('');

  const k = Number(knocker);
  const opponent = 1 - k;
  const hand: GinHand = {
    knocker: k,
    type,
    knockerDeadwood: type === 'knock' ? toNumber(knockerText) : 0,
    opponentDeadwood: toNumber(opponentText),
  };
  const overLimit = type === 'knock' && hand.knockerDeadwood > rules.knockLimit;
  const complete = opponentText !== '' && (type !== 'knock' || knockerText !== '');
  const result = ginHandResult(hand, rules);
  const verb = { knock: 'knocked', gin: 'went gin', bigGin: 'went big gin' }[type];

  return (
    <>
      <SectionLabel>Hand {state.hands.length + 1}</SectionLabel>
      <Card>
        <Text variant="small" tone="muted">
          Who ended the hand?
        </Text>
        <Segmented
          options={[
            { label: names[0], value: '0' },
            { label: names[1], value: '1' },
          ]}
          value={knocker}
          onChange={setKnocker}
        />
        <Segmented<GinHandType>
          options={[
            { label: 'Knock', value: 'knock' },
            { label: 'Gin', value: 'gin' },
            ...(rules.allowBigGin ? [{ label: 'Big gin', value: 'bigGin' as const }] : []),
          ]}
          value={type}
          onChange={setType}
        />
        {type === 'knock' ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <Text numberOfLines={1} style={{ flex: 1 }}>
              {names[k]}’s deadwood
            </Text>
            <NumberField label={`${names[k]} deadwood`} value={knockerText} onChangeText={setKnockerText} />
          </Row>
        ) : null}
        <Row style={{ justifyContent: 'space-between' }}>
          <Text numberOfLines={1} style={{ flex: 1 }}>
            {names[opponent]}’s deadwood
          </Text>
          <NumberField label={`${names[opponent]} deadwood`} value={opponentText} onChangeText={setOpponentText} />
        </Row>
        {overLimit ? (
          <Text variant="small" tone="danger">
            You can only knock with {rules.knockLimit} or less deadwood.
          </Text>
        ) : complete ? (
          <Text variant="small" tone="muted">
            {result.undercut
              ? `${names[result.winner]} undercuts and scores ${result.points}.`
              : `${names[k]} ${verb} and scores ${result.points}.`}
          </Text>
        ) : (
          <Text variant="small" tone="muted">
            Enter deadwood after laying off.
          </Text>
        )}
        <Button
          label="Score hand"
          disabled={!complete || overLimit}
          onPress={() => {
            haptic('success');
            update((s) => ({ ...s, hands: [...s.hands, hand] }));
          }}
        />
      </Card>
    </>
  );
}
