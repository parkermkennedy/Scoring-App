import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DragList } from '@/components/DragList';
import { Avatar, AvatarStack, Button, Card, Chip, DealerPuck, Field, IconButton, NumberField, Row, Screen, SectionLabel, Text, toNumber } from '@/components/ui';
import { playerRange, tracksDealer } from '@/lib/games';
import { isBuiltInKind } from '@/lib/rules';
import { PARTNERSHIPS, isTeamKind, wizardTotalRounds } from '@/lib/scoring';
import { useStore } from '@/lib/store';
import { space, useTheme } from '@/lib/theme';

export default function NewGame() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { games, data, rules, addPlayer, createSession } = useStore();
  const game = games.find((g) => g.id === id);
  // Games with a "play to" score start from the house-rules default and can be changed per game.
  const kindRules = game && isBuiltInKind(game.kind) ? rules[game.kind] : undefined;
  const defaultTarget = kindRules && 'target' in kindRules ? kindRules.target : undefined;

  // Seat order. Starts with whoever played this game last, otherwise the top of the roster.
  const [selected, setSelected] = useState<string[]>(() => {
    const max = game?.maxPlayers ?? 0;
    const last = data.sessions.find((s) => s.gameId === id);
    const inRoster = (pid: string) => data.players.some((p) => p.id === pid);
    const fromLast = last?.players.map((p) => p.id).filter(inRoster) ?? [];
    return (fromLast.length ? fromLast : data.players.map((p) => p.id)).slice(0, max);
  });
  const t = useTheme();
  const [name, setName] = useState('');
  const [target, setTarget] = useState(String(defaultTarget ?? ''));
  const [dealerId, setDealerId] = useState<string | null>(null);

  if (!game) return null;

  const seated = selected.flatMap((pid) => data.players.filter((p) => p.id === pid));
  const bench = data.players.filter((p) => !selected.includes(p.id));
  const full = seated.length >= game.maxPlayers;
  const need = game.minPlayers - seated.length;
  const hasTarget = defaultTarget !== undefined;
  const targetOk = !hasTarget || toNumber(target) > 0;
  const hasDealer = tracksDealer(game);
  // The first seat deals unless someone else is picked; falls back if that player leaves the table.
  const firstDealer = Math.max(0, seated.findIndex((p) => p.id === dealerId));

  const reorder = (from: number, to: number) =>
    setSelected((ids) => {
      const next = [...ids];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });

  const addNew = () => {
    if (!name.trim()) return;
    const pid = addPlayer(name);
    if (!full) setSelected((ids) => [...ids, pid]);
    setName('');
  };

  const start = () => {
    const sessionId = createSession(game, seated, {
      target: hasTarget ? toNumber(target) : undefined,
      firstDealer,
    });
    router.replace(`/session/${sessionId}`);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: `New ${game.name} game` }} />

      <SectionLabel>
        At the table, in seat order ({seated.length} of {playerRange(game).replace(' players', '')})
      </SectionLabel>
      <Card style={{ gap: 0, paddingVertical: space.xs, paddingHorizontal: space.sm }}>
        {seated.length === 0 ? (
          <Text tone="muted" style={{ padding: space.md }}>
            Nobody yet. Add players below.
          </Text>
        ) : null}
        <DragList
          items={seated}
          rowHeight={56}
          nameOf={(p) => p.name}
          onReorder={reorder}
          renderRow={(p, i, handle) => (
            <Row style={{ paddingHorizontal: space.xs }}>
              {handle}
              <Avatar id={p.id} name={p.name} size={34} />
              <Text variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
                {p.name}
              </Text>
              {hasDealer && i === firstDealer ? <DealerPuck size={20} /> : null}
              <View style={{ flex: 1 }} />
              <IconButton
                icon="close"
                label={`Take ${p.name} out of this game`}
                tone="muted"
                onPress={() => setSelected((ids) => ids.filter((x) => x !== p.id))}
              />
            </Row>
          )}
        />
        {seated.length > 1 ? (
          <Text variant="small" tone="muted" style={{ paddingHorizontal: space.md, paddingBottom: space.sm }}>
            Drag the handle to change the seat order.
          </Text>
        ) : null}
      </Card>

      {isTeamKind(game.kind) && seated.length === 4 ? (
        <>
          <SectionLabel>Teams</SectionLabel>
          <Card>
            {PARTNERSHIPS.map((seats, team) => (
              <Row key={team} style={{ gap: space.md }}>
                <AvatarStack players={seats.map((seat) => seated[seat])} ring={t.card} size={32} />
                <Text variant="title" numberOfLines={1} style={{ flex: 1 }}>
                  {seats.map((seat) => seated[seat].name).join(' & ')}
                </Text>
              </Row>
            ))}
            <Text variant="small" tone="muted">
              Partners sit across from each other, so seats 1 and 3 play seats 2 and 4. Drag players in the table above to change teams.
            </Text>
          </Card>
        </>
      ) : null}

      <SectionLabel>Add players</SectionLabel>
      <Card>
        {bench.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {bench.map((p) => (
              <Chip
                key={p.id}
                label={p.name}
                accessibilityLabel={`Add ${p.name} to this game`}
                leading={<Avatar id={p.id} name={p.name} size={28} />}
                disabled={full}
                onPress={() => setSelected((ids) => [...ids, p.id])}
              />
            ))}
          </View>
        ) : null}
        <Row>
          <Field
            accessibilityLabel="New player name"
            placeholder="New player name"
            value={name}
            onChangeText={setName}
            onSubmitEditing={addNew}
            submitBehavior="submit"
            returnKeyType="done"
            autoCapitalize="words"
            maxLength={24}
            style={{ flex: 1 }}
          />
          <Button label="Add" kind="secondary" compact onPress={addNew} disabled={!name.trim()} style={{ minHeight: 46 }} />
        </Row>
        {full ? (
          <Text variant="small" tone="muted">
            {game.name} takes up to {game.maxPlayers} players.
          </Text>
        ) : null}
      </Card>

      {hasDealer && seated.length > 1 ? (
        <>
          <SectionLabel>Who deals first?</SectionLabel>
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {seated.map((p, i) => (
                <Chip
                  key={p.id}
                  label={p.name}
                  accessibilityLabel={`${p.name} deals first`}
                  leading={<Avatar id={p.id} name={p.name} size={28} />}
                  selected={i === firstDealer}
                  onPress={() => setDealerId(p.id)}
                />
              ))}
            </View>
            <Text variant="small" tone="muted">
              The deal then passes down the seat order each {game.kind === 'gin' || isTeamKind(game.kind) ? 'hand' : game.kind === 'cribbage' ? 'deal' : 'round'}.
            </Text>
          </Card>
        </>
      ) : null}

      {hasTarget ? (
        <>
          <SectionLabel>Play to</SectionLabel>
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ flex: 1 }}>
                {game.kind === 'hearts' ? 'Game ends when someone reaches' : 'First to reach'}
              </Text>
              <NumberField label="Target score" value={target} onChangeText={setTarget} />
            </Row>
            {game.kind === 'cribbage' ? (
              <Row>
                <Chip label="121" selected={target === '121'} onPress={() => setTarget('121')} />
                <Chip label="61 (short game)" selected={target === '61'} onPress={() => setTarget('61')} />
              </Row>
            ) : null}
          </Card>
        </>
      ) : null}

      {game.kind === 'wizard' && seated.length >= game.minPlayers ? (
        <Text variant="small" tone="muted" style={{ marginLeft: space.xs }}>
          {seated.length} players means {wizardTotalRounds(seated.length)} rounds.
        </Text>
      ) : null}

      <Button
        label={need > 0 ? `Add ${need} more player${need === 1 ? '' : 's'}` : 'Deal me in'}
        icon={need > 0 ? undefined : 'play'}
        disabled={need > 0 || !targetOk}
        onPress={start}
      />
    </Screen>
  );
}
