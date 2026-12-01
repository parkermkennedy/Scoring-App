import { Stack, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Switch, View } from 'react-native';

import { haptic } from '@/components/motion';
import { Button, Card, Chip, Divider, EmptyState, NumberField, Row, Screen, SectionLabel, Segmented, Text, confirmAction, toNumber } from '@/components/ui';
import { describeRules, hasHouseRules, isBuiltInKind } from '@/lib/rules';
import { useStore } from '@/lib/store';
import { space, useTheme } from '@/lib/theme';
import type { BuiltInKind, HouseRules } from '@/lib/types';

export default function RulesEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { games, rules, setHouseRules, resetHouseRules } = useStore();
  const game = games.find((g) => g.id === id);
  // Bumped on reset so the number fields remount and show the standard values again.
  const [version, setVersion] = useState(0);

  if (!game || !isBuiltInKind(game.kind)) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'House rules' }} />
        <EmptyState icon="help-circle-outline" title="No rules to edit" body="Only the built-in games have house rules. Edit a template to change how it scores." />
      </Screen>
    );
  }

  const kind: BuiltInKind = game.kind;
  const changed = hasHouseRules(kind, rules);
  const set = <K extends BuiltInKind>(k: K, patch: Partial<HouseRules[K]>) => setHouseRules(k, { ...rules[k], ...patch });

  return (
    <Screen>
      <Stack.Screen options={{ title: `${game.name} house rules` }} />

      <Text tone="muted" style={{ marginHorizontal: space.xs }}>
        Play it your way. Changes save as you make them and apply to new games; games already started keep the rules they began with.
      </Text>

      <View key={version} style={{ gap: space.lg }}>
        {kind === 'wizard' ? (
          <>
            <SectionLabel>Scoring</SectionLabel>
            <Card>
              <NumberRow
                label="Points for a correct bid"
                hint="Before the per-trick bonus"
                value={rules.wizard.exactBase}
                onChange={(exactBase) => set('wizard', { exactBase })}
              />
              <Divider />
              <NumberRow
                label="Bonus per trick taken"
                hint="Added when the bid was correct"
                value={rules.wizard.perTrick}
                onChange={(perTrick) => set('wizard', { perTrick })}
              />
              <Divider />
              <NumberRow
                label="Penalty per trick off"
                hint="Lost for each trick over or under"
                value={rules.wizard.missPerTrick}
                onChange={(missPerTrick) => set('wizard', { missPerTrick })}
              />
            </Card>
            <SectionLabel>Bidding</SectionLabel>
            <Card>
              <ToggleRow
                label="Bids can’t add up to the tricks"
                hint="Someone has to be wrong every round. The app won’t let bids be locked in when they match the tricks available."
                value={rules.wizard.noEvenBids}
                onChange={(noEvenBids) => set('wizard', { noEvenBids })}
              />
            </Card>
          </>
        ) : null}

        {kind === 'hearts' ? (
          <>
            <SectionLabel>Game length</SectionLabel>
            <Card>
              <NumberRow
                label="Play to"
                hint="The game ends when someone reaches this"
                value={rules.hearts.target}
                min={1}
                onChange={(target) => set('hearts', { target })}
              />
              <Divider />
              <ToggleRow
                label="Exact landing sends you back"
                hint={`Hitting exactly ${rules.hearts.target} drops that player to ${Math.floor(rules.hearts.target / 2)}.`}
                value={rules.hearts.resetOnExact}
                onChange={(resetOnExact) => set('hearts', { resetOnExact })}
              />
            </Card>
            <SectionLabel>Shooting the moon</SectionLabel>
            <Card>
              <Segmented
                options={[
                  { label: 'Others get 26', value: 'add' },
                  { label: 'Shooter loses 26', value: 'subtract' },
                ]}
                value={rules.hearts.moon}
                onChange={(moon) => set('hearts', { moon })}
              />
              <Text variant="small" tone="muted">
                {rules.hearts.moon === 'add'
                  ? 'Whoever takes all 26 points scores 0 and everyone else adds 26.'
                  : 'Whoever takes all 26 points has 26 taken off their own score.'}
              </Text>
            </Card>
            <SectionLabel>Extra cards</SectionLabel>
            <Card>
              <ToggleRow
                label="Jack of diamonds is worth −10"
                hint="Each round you also mark who took the jack, and 10 comes off their score."
                value={rules.hearts.jackOfDiamonds}
                onChange={(jackOfDiamonds) => set('hearts', { jackOfDiamonds })}
              />
            </Card>
          </>
        ) : null}

        {kind === 'cribbage' ? (
          <>
            <SectionLabel>Game length</SectionLabel>
            <Card>
              <NumberRow
                label="Play to"
                hint="First to peg this many wins"
                value={rules.cribbage.target}
                min={1}
                onChange={(target) => set('cribbage', { target })}
              />
              <Row>
                <Chip
                  label="121"
                  selected={rules.cribbage.target === 121}
                  onPress={() => {
                    set('cribbage', { target: 121 });
                    setVersion((v) => v + 1);
                  }}
                />
                <Chip
                  label="61 (short game)"
                  selected={rules.cribbage.target === 61}
                  onPress={() => {
                    set('cribbage', { target: 61 });
                    setVersion((v) => v + 1);
                  }}
                />
              </Row>
              <Text variant="small" tone="muted">
                You can still change this for a single game when you start it.
              </Text>
            </Card>
          </>
        ) : null}

        {kind === 'gin' ? (
          <>
            <SectionLabel>Game length</SectionLabel>
            <Card>
              <NumberRow
                label="Play to"
                hint="The game ends when someone reaches this"
                value={rules.gin.target}
                min={1}
                onChange={(target) => set('gin', { target })}
              />
            </Card>
            <SectionLabel>Hands</SectionLabel>
            <Card>
              <NumberRow
                label="Knock with at most"
                hint="Deadwood allowed when knocking"
                value={rules.gin.knockLimit}
                onChange={(knockLimit) => set('gin', { knockLimit })}
              />
              <Divider />
              <NumberRow label="Gin bonus" hint="Plus the opponent’s deadwood" value={rules.gin.ginBonus} onChange={(ginBonus) => set('gin', { ginBonus })} />
              <Divider />
              <NumberRow
                label="Undercut bonus"
                hint="Plus the difference in deadwood"
                value={rules.gin.undercutBonus}
                onChange={(undercutBonus) => set('gin', { undercutBonus })}
              />
              <Divider />
              <ToggleRow
                label="Allow big gin"
                hint="Going out with all eleven cards melded"
                value={rules.gin.allowBigGin}
                onChange={(allowBigGin) => set('gin', { allowBigGin })}
              />
              {rules.gin.allowBigGin ? (
                <>
                  <Divider />
                  <NumberRow
                    label="Big gin bonus"
                    hint="Plus the opponent’s deadwood"
                    value={rules.gin.bigGinBonus}
                    onChange={(bigGinBonus) => set('gin', { bigGinBonus })}
                  />
                </>
              ) : null}
            </Card>
            <SectionLabel>End of game</SectionLabel>
            <Card>
              <NumberRow
                label="Box bonus"
                hint="Per hand won, for both players"
                value={rules.gin.boxBonus}
                onChange={(boxBonus) => set('gin', { boxBonus })}
              />
              <Divider />
              <NumberRow label="Game bonus" hint="For the winner" value={rules.gin.gameBonus} onChange={(gameBonus) => set('gin', { gameBonus })} />
              <Divider />
              <ToggleRow
                label="Shutout doubles the game bonus"
                hint="When the loser didn’t win a single hand"
                value={rules.gin.shutoutDoubles}
                onChange={(shutoutDoubles) => set('gin', { shutoutDoubles })}
              />
            </Card>
          </>
        ) : null}
        {kind === 'spades' ? (
          <>
            <SectionLabel>Game length</SectionLabel>
            <Card>
              <NumberRow
                label="Play to"
                hint="First team to reach this wins"
                value={rules.spades.target}
                min={1}
                onChange={(target) => set('spades', { target })}
              />
            </Card>
            <SectionLabel>Nil bids</SectionLabel>
            <Card>
              <NumberRow
                label="Nil"
                hint="Won for taking no tricks, lost otherwise"
                value={rules.spades.nilBonus}
                onChange={(nilBonus) => set('spades', { nilBonus })}
              />
              <Divider />
              <ToggleRow
                label="Allow blind nil"
                hint="Bidding nil before looking at your cards"
                value={rules.spades.allowBlindNil}
                onChange={(allowBlindNil) => set('spades', { allowBlindNil })}
              />
              {rules.spades.allowBlindNil ? (
                <>
                  <Divider />
                  <NumberRow
                    label="Blind nil"
                    hint="Won or lost on a blind nil"
                    value={rules.spades.blindNilBonus}
                    onChange={(blindNilBonus) => set('spades', { blindNilBonus })}
                  />
                </>
              ) : null}
            </Card>
            <SectionLabel>Bags</SectionLabel>
            <Card>
              <NumberRow
                label="Bags before a penalty"
                hint="Set to 0 to play without a bag penalty"
                value={rules.spades.bagLimit}
                onChange={(bagLimit) => set('spades', { bagLimit })}
              />
              <Divider />
              <NumberRow
                label="Bag penalty"
                hint="Points lost each time the limit is reached"
                value={rules.spades.bagPenalty}
                onChange={(bagPenalty) => set('spades', { bagPenalty })}
              />
            </Card>
          </>
        ) : null}

        {kind === 'euchre' ? (
          <>
            <SectionLabel>Game length</SectionLabel>
            <Card>
              <NumberRow
                label="Play to"
                hint="First team to reach this wins"
                value={rules.euchre.target}
                min={1}
                onChange={(target) => set('euchre', { target })}
              />
            </Card>
            <SectionLabel>Points</SectionLabel>
            <Card>
              <NumberRow
                label="March"
                hint="Callers take all five tricks"
                value={rules.euchre.marchPoints}
                onChange={(marchPoints) => set('euchre', { marchPoints })}
              />
              <Divider />
              <NumberRow
                label="Loner march"
                hint="A lone caller takes all five"
                value={rules.euchre.lonerPoints}
                onChange={(lonerPoints) => set('euchre', { lonerPoints })}
              />
              <Divider />
              <NumberRow
                label="Euchre"
                hint="To the defenders when callers take under three"
                value={rules.euchre.euchrePoints}
                onChange={(euchrePoints) => set('euchre', { euchrePoints })}
              />
            </Card>
          </>
        ) : null}
      </View>

      <SectionLabel>{changed ? 'Your rules in plain words' : 'Standard rules in plain words'}</SectionLabel>
      <Card style={{ gap: space.sm }}>
        {describeRules(kind, rules).map((line, i) => (
          <Text key={i} variant="small">
            {line}
          </Text>
        ))}
      </Card>

      <Button
        label="Reset to standard rules"
        icon="refresh"
        kind="secondary"
        disabled={!changed}
        onPress={() =>
          confirmAction(`Reset ${game.name} to standard rules?`, 'Your house rules for this game will be cleared.', 'Reset', () => {
            resetHouseRules(kind);
            setVersion((v) => v + 1);
          })
        }
      />
    </Screen>
  );
}

function RuleRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', gap: space.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontWeight: '600' }}>{label}</Text>
        {hint ? (
          <Text variant="small" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
      {children}
    </Row>
  );
}

/** A numeric rule. Saves on every valid keystroke; an empty or too-small entry is ignored until fixed. */
function NumberRow({
  label,
  hint,
  value,
  onChange,
  min = 0,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
}) {
  const [text, setText] = useState(String(value));
  return (
    <RuleRow label={label} hint={hint}>
      <NumberField
        label={label}
        value={text}
        placeholder={String(value)}
        onChangeText={(next) => {
          setText(next);
          if (next !== '' && toNumber(next) >= min) onChange(toNumber(next));
        }}
      />
    </RuleRow>
  );
}

function ToggleRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (value: boolean) => void }) {
  const t = useTheme();
  return (
    <RuleRow label={label} hint={hint}>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={(next) => {
          haptic('select');
          onChange(next);
        }}
        trackColor={{ true: t.accent, false: t.sunken }}
      />
    </RuleRow>
  );
}
