import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text as RNText, View } from 'react-native';

import { CountUp, GrowBar, Rise } from '@/components/motion';
import {
  Avatar,
  Button,
  Card,
  Divider,
  EmptyState,
  Felt,
  Field,
  IconButton,
  Row,
  Screen,
  SectionLabel,
  Text,
  confirmAction,
  formatPercent,
  goBack,
  type IconName,
} from '@/components/ui';
import { gameLook } from '@/lib/games';
import { plural } from '@/lib/scoring';
import { playerStats, type Outcome } from '@/lib/stats';
import { useStore } from '@/lib/store';
import { font, radius, space, useTheme } from '@/lib/theme';

export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTheme();
  const { data, games, renamePlayer, removePlayer } = useStore();
  const player = data.players.find((p) => p.id === id);
  const stats = useMemo(() => playerStats(id, data.sessions), [id, data.sessions]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  if (!player) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        <EmptyState icon="help-circle-outline" title="Player not found" body="This player may have been removed." />
      </Screen>
    );
  }

  const saveName = () => {
    const next = draft.trim();
    if (next && next !== player.name) renamePlayer(player.id, next);
    setEditing(false);
  };

  const unfinished = data.sessions.filter((s) => !s.finishedAt && s.players.some((p) => p.id === player.id)).length;
  const gameOf = (gameId: string) => games.find((g) => g.id === gameId);
  const currentName = (pid: string, fallback: string) => data.players.find((p) => p.id === pid)?.name ?? fallback;

  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />

      <Felt style={{ alignItems: 'center', paddingVertical: space.xl, gap: space.md }}>
        <Avatar id={player.id} name={player.name} size={84} ring={t.onFelt} />
        {editing ? (
          <Row style={{ alignSelf: 'stretch' }}>
            <Field
              accessibilityLabel="Player name"
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={saveName}
              autoFocus
              selectTextOnFocus
              autoCapitalize="words"
              returnKeyType="done"
              maxLength={24}
              style={{ flex: 1, backgroundColor: t.card }}
            />
            <Button label="Save" kind="onFelt" compact onPress={saveName} style={{ minHeight: 46 }} />
          </Row>
        ) : (
          <Row style={{ gap: space.xs }}>
            <Text variant="display" tone="onFelt" numberOfLines={1} style={{ flexShrink: 1 }}>
              {player.name}
            </Text>
            <IconButton
              icon="pencil"
              label={`Rename ${player.name}`}
              tone="onFelt"
              size={18}
              onPress={() => {
                setDraft(player.name);
                setEditing(true);
              }}
            />
          </Row>
        )}
        <Text tone="onFeltMuted" style={{ textAlign: 'center' }}>
          {stats.played ? headline(stats.played, stats.winRate, stats.currentStreak) : 'No finished games yet'}
        </Text>
      </Felt>

      {stats.played === 0 ? (
        <EmptyState
          icon="stats-chart"
          title="Stats start with a finished game"
          body={
            unfinished
              ? `${player.name} has ${plural(unfinished, 'game')} still in progress. Play one through to the end to see it here.`
              : 'Play a game through to its end and the record will appear here. Games ended early don’t count.'
          }
        />
      ) : (
        <>
          <SectionLabel>Overall record</SectionLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <StatTile label="Played" value={stats.played} icon="albums" index={0} />
            <StatTile label="Wins" value={stats.wins} icon="trophy" index={1} highlight />
            <StatTile label="Win rate" value={Math.round(stats.winRate * 100)} suffix="%" icon="pie-chart" index={2} />
            <StatTile label="Ties" value={stats.ties} icon="git-compare" index={3} />
          </View>

          <SectionLabel>Streaks and recent form</SectionLabel>
          <Card>
            <Row style={{ gap: space.lg }}>
              <StreakFigure label="Current streak" value={stats.currentStreak} hot={stats.currentStreak >= 2} />
              <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: t.border }} />
              <StreakFigure label="Longest streak" value={stats.longestStreak} />
            </Row>
            <Divider />
            <View style={{ gap: space.sm }}>
              <Text variant="small" tone="muted">
                Last {plural(stats.recent.length, 'game')}, oldest first
              </Text>
              <View
                accessible
                accessibilityLabel={`Recent results: ${stats.recent.map((r) => r.outcome).join(', ')}`}
                style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}
              >
                {stats.recent.map((r) => (
                  <FormPip key={r.sessionId} outcome={r.outcome} />
                ))}
              </View>
            </View>
          </Card>

          <SectionLabel>By game</SectionLabel>
          <Card style={{ gap: space.lg }}>
            {stats.byGame.map((g, i) => {
              const game = gameOf(g.gameId);
              const look = gameLook(game);
              return (
                <View key={g.gameId} style={{ gap: space.sm }}>
                  {i > 0 ? <Divider /> : null}
                  <Row style={{ justifyContent: 'space-between', marginTop: i > 0 ? space.sm : 0 }}>
                    <Row style={{ gap: 6, flexShrink: 1 }}>
                      <RNText style={{ fontSize: 18, lineHeight: 22, color: look.color }}>{look.glyph}</RNText>
                      <Text variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {game?.name ?? 'Deleted game'}
                      </Text>
                    </Row>
                    <Text variant="heading">{formatPercent(g.winRate)}</Text>
                  </Row>
                  <GrowBar fraction={g.winRate} color={look.color} track={t.sunken} />
                  <Text variant="small" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                    {plural(g.wins, 'win')} in {plural(g.played, 'game')}
                    {g.ties ? ` · ${plural(g.ties, 'tie')}` : ''}
                    {` · best ${g.best} · average ${g.average}`}
                  </Text>
                </View>
              );
            })}
          </Card>

          {stats.headToHead.length > 0 ? (
            <>
              <SectionLabel>Head to head</SectionLabel>
              <Card style={{ gap: space.lg }}>
                {stats.headToHead.map((h, i) => {
                  const name = currentName(h.opponentId, h.opponentName);
                  const decided = h.wins + h.losses;
                  return (
                    <View key={h.opponentId} style={{ gap: space.sm }}>
                      {i > 0 ? <Divider /> : null}
                      <Row style={{ gap: space.md, marginTop: i > 0 ? space.sm : 0 }}>
                        <Avatar id={h.opponentId} name={name} size={36} />
                        <View style={{ flex: 1 }}>
                          <Text variant="title" numberOfLines={1}>
                            vs {name}
                          </Text>
                          <Text variant="small" tone="muted">
                            {plural(h.games, 'game')} together
                          </Text>
                        </View>
                        <RNText
                          accessibilityLabel={`${player.name} ${h.wins}, ${name} ${h.losses}`}
                          style={{ fontFamily: font.display, fontSize: 22, lineHeight: 28, color: t.text, fontVariant: ['tabular-nums'] }}
                        >
                          {h.wins}
                          <RNText style={{ color: t.muted }}> – </RNText>
                          {h.losses}
                        </RNText>
                      </Row>
                      {decided > 0 ? <GrowBar fraction={h.wins / decided} color={t.accent} track={t.sunken} height={6} /> : null}
                    </View>
                  );
                })}
                <Text variant="small" tone="muted">
                  Wins for {player.name} on the left. Games someone else won count for neither.
                </Text>
              </Card>
            </>
          ) : null}
        </>
      )}

      <Button
        label="Remove player"
        icon="trash-outline"
        kind="danger"
        onPress={() =>
          confirmAction(
            `Remove ${player.name}?`,
            'They stay in games already saved, but won’t be offered for new ones and their stats page goes away.',
            'Remove',
            () => {
              goBack(router, '/players');
              removePlayer(player.id);
            },
          )
        }
      />
    </Screen>
  );
}

function headline(played: number, winRate: number, streak: number): string {
  if (streak >= 3) return `On a ${streak}-game winning streak`;
  if (played >= 3 && winRate >= 0.6) return 'A force at the table';
  if (played >= 3 && winRate === 0) return 'Due a win any day now';
  return `${plural(played, 'game')} in the books`;
}

function StatTile({
  label,
  value,
  suffix = '',
  icon,
  index,
  highlight,
}: {
  label: string;
  value: number;
  suffix?: string;
  icon: IconName;
  index: number;
  highlight?: boolean;
}) {
  const t = useTheme();
  return (
    <Rise index={index} style={{ flexGrow: 1, flexBasis: '46%' }}>
      <View
        accessible
        accessibilityLabel={`${label}: ${value}${suffix}`}
        style={{
          backgroundColor: highlight ? t.goldSoft : t.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: highlight ? t.goldBright : t.border,
          padding: space.lg,
          gap: space.xs,
        }}
      >
        <Row style={{ gap: 6 }}>
          <Ionicons name={icon} size={14} color={highlight ? t.gold : t.muted} />
          <Text variant="label" tone={highlight ? 'gold' : 'muted'}>
            {label}
          </Text>
        </Row>
        <CountUp
          value={value}
          format={(n) => `${n}${suffix}`}
          style={{ fontFamily: font.display, fontSize: 36, lineHeight: 42, color: t.text, fontVariant: ['tabular-nums'] }}
        />
      </View>
    </Rise>
  );
}

function StreakFigure({ label, value, hot }: { label: string; value: number; hot?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${label}: ${plural(value, 'win')}`}>
      <Text variant="small" tone="muted">
        {label}
      </Text>
      <Row style={{ gap: 6 }}>
        <RNText style={{ fontFamily: font.display, fontSize: 30, lineHeight: 36, color: t.text, fontVariant: ['tabular-nums'] }}>{value}</RNText>
        {hot ? <Ionicons name="flame" size={22} color={t.goldBright} /> : null}
      </Row>
    </View>
  );
}

function FormPip({ outcome }: { outcome: Outcome }) {
  const t = useTheme();
  const look = {
    win: { bg: t.accent, fg: t.onAccent, letter: 'W' },
    tie: { bg: t.goldSoft, fg: t.gold, letter: 'T' },
    loss: { bg: t.sunken, fg: t.muted, letter: 'L' },
  }[outcome];
  return (
    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: look.bg, alignItems: 'center', justifyContent: 'center' }}>
      <RNText style={{ color: look.fg, fontSize: 12, fontWeight: '800' }}>{look.letter}</RNText>
    </View>
  );
}
