import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, Text as RNText, View } from 'react-native';

import { PressableScale, haptic } from '@/components/motion';

import { AvatarStack, Button, Card, Divider, Felt, EmptyState, IconButton, Row, Screen, SectionLabel, Text, confirmAction, formatDate, goBack } from '@/components/ui';
import { describeCustom, gameLook, isPreset, playerRange } from '@/lib/games';
import { describeRules, hasHouseRules, isBuiltInKind } from '@/lib/rules';
import { standings, summarize, winnerLine } from '@/lib/scoring';
import { useStore } from '@/lib/store';
import { radius, space, useTheme } from '@/lib/theme';
import type { Session } from '@/lib/types';

export default function GameDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { games, data, rules: houseRules, deleteTemplate, ready } = useStore();
  const game = games.find((g) => g.id === id);
  const t = useTheme();

  if (!game) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        {ready ? <EmptyState icon="help-circle-outline" title="Game not found" body="This game may have been deleted." /> : null}
      </Screen>
    );
  }

  const sessions = data.sessions
    .filter((s) => s.gameId === game.id)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const active = sessions.filter((s) => !s.finishedAt);
  const finished = sessions.filter((s) => s.finishedAt);
  const houseRuled = isBuiltInKind(game.kind) ? hasHouseRules(game.kind, houseRules) : !!data.presetRules?.[game.id];
  // Rule-aware games have their own editor; preloaded round-total games and templates share one.
  const editRules = () =>
    isBuiltInKind(game.kind)
      ? router.push(`/rules/${game.id}`)
      : router.push({ pathname: '/template', params: isPreset(game) ? { preset: game.id } : { id: game.id } });
  const rules = isBuiltInKind(game.kind) ? describeRules(game.kind, houseRules) : describeCustom(game);

  return (
    <Screen>
      <Stack.Screen
        options={{
          // The felt panel below carries the name.
          title: '',
          headerRight: () => (
            <Button
              label={game.builtIn ? 'House rules' : 'Edit'}
              icon={game.builtIn ? 'options' : undefined}
              kind="ghost"
              compact
              onPress={editRules}
            />
          ),
        }}
      />

      <Felt style={{ gap: space.lg }}>
        <Row style={{ gap: space.md }}>
          <RNText accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 44, lineHeight: 50, color: t.onFelt }}>
            {gameLook(game).glyph}
          </RNText>
          <View style={{ flex: 1 }}>
            <Text variant="display" tone="onFelt" numberOfLines={1} adjustsFontSizeToFit>
              {game.name}
            </Text>
            <Text tone="onFeltMuted">
              {playerRange(game)}
              {game.blurb ? ` \u00b7 ${game.blurb}` : ''}
            </Text>
          </View>
        </Row>
        <PressableScale
          accessibilityRole="button"
          onPress={() => {
            haptic('tap');
            router.push(`/game/${game.id}/new`);
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: space.sm,
            minHeight: 52,
            borderRadius: radius.lg,
            backgroundColor: t.goldBright,
          }}
        >
          <Ionicons name="play" size={18} color="#3A2A05" />
          <RNText style={{ color: '#3A2A05', fontSize: 17, fontWeight: '800' }}>Start new game</RNText>
        </PressableScale>
      </Felt>

      {active.length > 0 ? (
        <>
          <SectionLabel>Continue a game</SectionLabel>
          <SessionList sessions={active} />
        </>
      ) : null}

      <SectionLabel>{houseRuled ? 'How scoring works · your house rules' : 'How scoring works'}</SectionLabel>
      <Card style={{ gap: space.sm }}>
        {rules.map((line, i) => (
          <Row key={i} style={{ alignItems: 'flex-start', gap: space.md }}>
            <RNText style={{ color: gameLook(game).color, fontSize: 14, lineHeight: 22 }}>{gameLook(game).glyph}</RNText>
            <Text style={{ flex: 1 }}>{line}</Text>
          </Row>
        ))}
        {game.builtIn ? (
          <Button
            label={houseRuled ? 'Edit house rules' : 'Play by different rules?'}
            icon="options"
            kind="secondary"
            compact
            onPress={editRules}
            style={{ alignSelf: 'flex-start', marginTop: space.xs }}
          />
        ) : null}
      </Card>

      {finished.length > 0 ? (
        <>
          <SectionLabel>Finished games</SectionLabel>
          <SessionList sessions={finished} />
        </>
      ) : null}

      {!game.builtIn ? (
        <Button
          label="Delete template"
          icon="trash-outline"
          kind="danger"
          onPress={() =>
            confirmAction(
              `Delete ${game.name}?`,
              sessions.length
                ? 'This also deletes every saved game played with this template.'
                : 'This removes the template from your catalog.',
              'Delete',
              () => {
                goBack(router, '/');
                deleteTemplate(game.id);
              },
            )
          }
        />
      ) : null}
    </Screen>
  );
}

function SessionList({ sessions }: { sessions: Session[] }) {
  return (
    <Card style={{ gap: 0, paddingVertical: space.xs }}>
      {sessions.map((s, i) => (
        <View key={s.id}>
          {i > 0 ? <Divider /> : null}
          <SessionRow session={s} />
        </View>
      ))}
    </Card>
  );
}

function SessionRow({ session }: { session: Session }) {
  const t = useTheme();
  const router = useRouter();
  const { data, deleteSession } = useStore();
  const summary = summarize(session);
  const names = session.players.map((p) => data.players.find((r) => r.id === p.id)?.name ?? p.name);
  const scoreLine = standings(summary, names)
    .map((s) => `${s.label} ${s.total}`)
    .join('  ·  ');

  return (
    <Row style={{ paddingVertical: space.md }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${summary.finished ? 'View' : 'Continue'} game from ${formatDate(session.updatedAt)}. ${scoreLine}`}
        onPress={() => router.push(`/session/${session.id}`)}
        style={({ pressed }) => ({ flex: 1, gap: 2, opacity: pressed ? 0.6 : 1 })}
      >
        {summary.finished ? (
          <Row style={{ gap: space.xs }}>
            <Ionicons name="trophy" size={14} color={t.gold} />
            <Text variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
              {winnerLine(summary, names)}
            </Text>
          </Row>
        ) : (
          <Text variant="title">{summary.status}</Text>
        )}
        <Text variant="small" numberOfLines={2} style={{ fontVariant: ['tabular-nums'] }}>
          {scoreLine}
        </Text>
        <Row style={{ marginTop: 4 }}>
          <AvatarStack players={session.players.map((p, i) => ({ id: p.id, name: names[i] }))} ring={t.card} size={22} />
          <Text variant="small" tone="muted">
            {formatDate(session.finishedAt ?? session.updatedAt)}
            {session.endedManually ? ' \u00b7 ended early' : ''}
          </Text>
        </Row>
      </Pressable>
      <IconButton
        icon="trash-outline"
        label="Delete this game"
        tone="muted"
        onPress={() =>
          confirmAction('Delete this game?', 'Its scores will be removed for good.', 'Delete', () =>
            deleteSession(session.id),
          )
        }
      />
      <Ionicons name="chevron-forward" size={18} color={t.muted} />
    </Row>
  );
}
