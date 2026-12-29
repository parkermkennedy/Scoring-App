import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { TableToolsButton, TableToolsSheet } from '@/components/TableTools';
import { DealerBar, Scoreboard } from '@/components/Scoreboard';
import { Confetti, Pop, haptic } from '@/components/motion';
import { CribbagePanel } from '@/components/panels/CribbagePanel';
import { CustomPanel } from '@/components/panels/CustomPanel';
import { EuchrePanel } from '@/components/panels/EuchrePanel';
import { GinPanel } from '@/components/panels/GinPanel';
import { HeartsPanel } from '@/components/panels/HeartsPanel';
import { SpadesPanel } from '@/components/panels/SpadesPanel';
import { WizardPanel } from '@/components/panels/WizardPanel';
import { Button, EmptyState, Felt, Row, Screen, Text, confirmAction, goBack } from '@/components/ui';
import { canUndo, cribbageSkunk, currentDealer, spadesScore, summarize, undoLast, winnerLine, type Summary } from '@/lib/scoring';
import { useSessionNames, useStore } from '@/lib/store';
import { space, useTheme } from '@/lib/theme';
import type { CribbageState, GameState, Session } from '@/lib/types';

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTheme();
  const { data, games, settings, updateState, setEnded, setDealer, deleteSession } = useStore();
  const session = data.sessions.find((s) => s.id === id);
  const names = useSessionNames(session);

  // Celebrate only when the game ends while you are watching, not every time a finished game is reopened.
  const finishedNow = session ? summarize(session).finished : false;
  const wasFinished = useRef(finishedNow);
  const [burst, setBurst] = useState(0);
  const [confetti, setConfetti] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  useEffect(() => {
    if (finishedNow && !wasFinished.current) {
      setBurst((n) => n + 1);
      setConfetti(true);
      haptic('win');
    }
    wasFinished.current = finishedNow;
  }, [finishedNow]);

  // Keeps the scoreboard lit on the table while a game is open, unless switched off in Settings.
  useEffect(() => {
    if (!settings.keepAwake) return;
    // A browser may refuse, e.g. on low battery. Scoring still works, so it isn't worth interrupting the game.
    const held = activateKeepAwakeAsync('game').then(
      () => true,
      (err) => {
        console.warn('Could not keep the screen awake:', err);
        return false;
      },
    );
    return () => {
      // Releasing a lock that was never granted is itself an error on web.
      held
        .then((active) => (active ? deactivateKeepAwake('game') : undefined))
        .catch((err) => console.warn('Could not let the screen sleep again:', err));
    };
  }, [settings.keepAwake]);

  if (!session) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        <EmptyState icon="help-circle-outline" title="Game not found" body="This game may have been deleted." />
      </Screen>
    );
  }

  const game = games.find((g) => g.id === session.gameId);
  const summary = summarize(session);
  const players = session.players.map((p, i) => ({ id: p.id, name: names[i] ?? p.name }));
  const dealer = currentDealer(session);

  // Each panel only ever receives and returns its own kind of state.
  const update = <S extends GameState>(fn: (s: S) => S) => updateState(session.id, (s) => fn(s as S));

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Stack.Screen
        options={{ title: game?.name ?? 'Game', headerRight: () => <TableToolsButton onPress={() => setToolsOpen(true)} /> }}
      />
      <Screen>
        <Felt>
          {summary.finished ? (
            <Pop trigger={burst}>
              <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: t.goldBright, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="trophy" size={26} color="#3A2A05" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="heading" tone="onFelt" style={{ fontSize: 26, lineHeight: 32 }}>
                    {winnerLine(summary, players.map((p) => p.name))}
                  </Text>
                  <Text tone="onFeltMuted">{summary.natural ? summary.status : 'Ended early · not counted in stats'}</Text>
                </View>
              </View>
            </Pop>
          ) : (
            <Text tone="onFeltMuted" style={{ fontWeight: '600' }}>
              {summary.status}
              {summary.highWins ? '' : ' · lowest score wins'}
            </Text>
          )}

          <Scoreboard
            players={players}
            sides={summary.sides}
            totals={summary.totals}
            leaders={summary.leaders}
            finished={summary.finished}
            notes={scoreNotes(session, summary)}
            dealer={dealer}
          />

          {dealer !== null && !summary.finished ? (
            <DealerBar
              players={players}
              dealer={dealer}
              onPick={(seat) => setDealer(session.id, seat)}
              onNext={
                session.state.kind === 'cribbage'
                  ? () => update<CribbageState>((s) => ({ ...s, dealer: s.dealer + 1 }))
                  : undefined
              }
            />
          ) : null}
        </Felt>

        <Panel session={session} players={players} finished={summary.finished} dealer={dealer} update={update} />

        <Row style={{ flexWrap: 'wrap', marginTop: space.sm }}>
          {session.endedManually ? (
            <Button
              label="Reopen game"
              icon="lock-open-outline"
              kind="secondary"
              compact
              onPress={() => setEnded(session.id, false)}
            />
          ) : (
            <Button
              label="Undo last"
              icon="arrow-undo"
              kind="secondary"
              compact
              disabled={!canUndo(session.state)}
              onPress={() => updateState(session.id, undoLast)}
            />
          )}
          {!summary.finished ? (
            <Button
              label="End game now"
              icon="flag-outline"
              kind="secondary"
              compact
              onPress={() =>
                confirmAction(
                  'End this game now?',
                  'Whoever is ahead is shown as the winner, but games ended early don’t count in player stats. You can reopen it later.',
                  'End game',
                  () => setEnded(session.id, true),
                )
              }
            />
          ) : null}
          {summary.finished && game ? (
            <Button label="Play again" icon="refresh" compact onPress={() => router.replace(`/game/${game.id}/new`)} />
          ) : null}
          <Button
            label="Delete"
            icon="trash-outline"
            kind="danger"
            compact
            onPress={() =>
              confirmAction('Delete this game?', 'Its scores will be removed for good.', 'Delete', () => {
                goBack(router, `/game/${session.gameId}`);
                deleteSession(session.id);
              })
            }
          />
        </Row>
      </Screen>
      <TableToolsSheet open={toolsOpen} onClose={() => setToolsOpen(false)} />
      {confetti ? <Confetti key={burst} onDone={() => setConfetti(false)} /> : null}
    </View>
  );
}

function scoreNotes(session: Session, summary: Summary): (string | null)[] | undefined {
  const s = session.state;
  if (s.kind === 'spades') return spadesScore(s).bags.map((bags) => `${bags} bag${bags === 1 ? '' : 's'}`);
  if (s.kind !== 'cribbage' || !summary.natural) return undefined;
  return summary.totals.map((total, i) => {
    if (summary.winners.includes(i)) return null;
    const skunk = cribbageSkunk(total, s.target);
    return skunk === 'double' ? 'Double skunked' : skunk === 'skunk' ? 'Skunked' : null;
  });
}

function Panel({
  session,
  players,
  finished,
  dealer,
  update,
}: {
  session: Session;
  players: { id: string; name: string }[];
  finished: boolean;
  dealer: number | null;
  update: <S extends GameState>(fn: (s: S) => S) => void;
}) {
  const s = session.state;
  const names = players.map((p) => p.name);
  const ids = players.map((p) => p.id);
  switch (s.kind) {
    case 'wizard':
      return <WizardPanel state={s} names={names} ids={ids} finished={finished} dealer={dealer} update={update} />;
    case 'hearts':
      return <HeartsPanel state={s} names={names} ids={ids} finished={finished} update={update} />;
    case 'cribbage':
      return <CribbagePanel state={s} names={names} ids={ids} finished={finished} update={update} />;
    case 'gin':
      return <GinPanel state={s} names={names} ids={ids} finished={finished} update={update} />;
    case 'spades':
      return <SpadesPanel state={s} names={names} ids={ids} finished={finished} dealer={dealer} update={update} />;
    case 'euchre':
      return <EuchrePanel state={s} names={names} ids={ids} finished={finished} update={update} />;
    case 'custom':
      return <CustomPanel state={s} names={names} ids={ids} finished={finished} update={update} />;
  }
}
