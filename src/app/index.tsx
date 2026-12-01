import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { Pressable, ScrollView, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SortableGrid } from '@/components/SortableGrid';
import { PressableScale, Rise, haptic } from '@/components/motion';
import { AvatarStack, Felt, Row, Screen, SectionLabel, Text, useCardStyle } from '@/components/ui';
import { gameLook, playerRange } from '@/lib/games';
import { plural, standings, summarize } from '@/lib/scoring';
import { useStore } from '@/lib/store';
import { font, radius, space, useTheme } from '@/lib/theme';
import type { GameDef, Session } from '@/lib/types';

export default function Home() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { games, data, settings, updateSettings, setGameOrder } = useStore();
  const list = settings.homeView === 'list';

  const live = data.sessions
    .filter((s) => !s.finishedAt && games.some((g) => g.id === s.gameId))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 8);
  const inPlay = (gameId: string) => data.sessions.filter((s) => s.gameId === gameId && !s.finishedAt).length;

  return (
    <Screen edgeToEdge>
      <Stack.Screen options={{ headerShown: false }} />

      <Felt style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0, paddingTop: insets.top + space.xl, paddingBottom: space.xl, gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
          <View style={{ flex: 1, gap: space.xs }}>
            <Text variant="display" tone="onFelt">
              Scorekeeper
            </Text>
            <Text tone="onFeltMuted">Deal the cards. We’ll keep the score.</Text>
          </View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Settings"
            scaleTo={0.9}
            onPress={() => router.push('/settings')}
            hitSlop={8}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.feltLine, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="settings-sharp" size={22} color={t.onFelt} />
          </PressableScale>
        </View>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={data.players.length ? `Players, ${data.players.length} saved. View players and stats` : 'Add players'}
          onPress={() => router.push('/players')}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            backgroundColor: t.feltLine,
            borderRadius: radius.lg,
            paddingVertical: space.md,
            paddingHorizontal: space.md,
          }}
        >
          {data.players.length ? (
            <AvatarStack players={data.players} ring={t.felt} size={32} max={5} />
          ) : (
            <Ionicons name="person-add" size={22} color={t.onFelt} />
          )}
          <View style={{ flex: 1 }}>
            <Text tone="onFelt" style={{ fontWeight: '700' }}>
              {data.players.length ? 'Players & stats' : 'Add your players'}
            </Text>
            <Text variant="small" tone="onFeltMuted">
              {data.players.length ? `${plural(data.players.length, 'player')} at the table` : 'Save names once, reuse them in every game'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.onFelt} />
        </PressableScale>
      </Felt>

      {live.length > 0 ? (
        <View style={{ gap: space.md }}>
          <SectionLabel style={{ marginLeft: space.lg + space.xs, marginBottom: 0 }}>Pick up where you left off</SectionLabel>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.sm }}
          >
            {live.map((s, i) => (
              <Rise key={s.id} index={i}>
                <LiveCard session={s} game={games.find((g) => g.id === s.gameId)!} />
              </Rise>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <SectionLabel style={{ marginBottom: 0 }}>Games</SectionLabel>
          <ViewToggle value={settings.homeView} onChange={(homeView) => updateSettings({ homeView })} />
        </Row>

        <SortableGrid
          // Remounted when the layout changes so every item starts in its new slot.
          key={settings.homeView}
          items={games}
          columns={list ? 1 : 2}
          itemHeight={list ? LIST_ROW_HEIGHT : TILE_HEIGHT}
          gap={list ? space.sm : space.md}
          labelOf={(g) => `${g.name}, ${playerRange(g)}${inPlay(g.id) ? `, ${plural(inPlay(g.id), 'game')} in progress` : ''}`}
          onPressItem={(g) => router.push(`/game/${g.id}`)}
          onReorder={setGameOrder}
          renderItem={(g) => (list ? <GameRow game={g} inPlay={inPlay(g.id)} /> : <GameTile game={g} inPlay={inPlay(g.id)} />)}
        />

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="New game template"
          onPress={() => router.push('/template')}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.md,
            minHeight: LIST_ROW_HEIGHT,
            borderRadius: radius.lg,
            borderWidth: 1.5,
            borderStyle: 'dashed',
            borderColor: t.border,
            paddingHorizontal: space.md,
          }}
        >
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="add" size={24} color={t.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700' }}>New game template</Text>
            <Text variant="small" tone="muted">
              Score any game your way
            </Text>
          </View>
        </PressableScale>

        <Text variant="small" tone="muted" style={{ textAlign: 'center' }}>
          Press and hold a game to move it.
        </Text>
      </View>
    </Screen>
  );
}

const TILE_HEIGHT = 148;
const LIST_ROW_HEIGHT = 68;

/** Switches the games between a two-column grid of tiles and a compact list. */
function ViewToggle({ value, onChange }: { value: 'tiles' | 'list'; onChange: (value: 'tiles' | 'list') => void }) {
  const t = useTheme();
  const option = (view: 'tiles' | 'list', icon: 'grid' | 'list', label: string) => {
    const active = value === view;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: active }}
        onPress={() => {
          if (active) return;
          haptic('select');
          onChange(view);
        }}
        hitSlop={4}
        style={{
          width: 40,
          height: 32,
          borderRadius: radius.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: active ? t.card : 'transparent',
          boxShadow: active ? `0 1px 4px ${t.shadow}` : undefined,
        }}
      >
        <Ionicons name={icon} size={18} color={active ? t.accent : t.muted} />
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', gap: 3, padding: 3, borderRadius: radius.sm + 3, backgroundColor: t.sunken }}>
      {option('tiles', 'grid', 'Show games as tiles')}
      {option('list', 'list', 'Show games as a list')}
    </View>
  );
}

function InPlay({ count }: { count: number }) {
  const t = useTheme();
  if (count === 0) return null;
  return (
    <Row style={{ gap: 5 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: t.accent }} />
      <Text variant="small" tone="accent" style={{ fontWeight: '700' }}>
        {count} in play
      </Text>
    </Row>
  );
}

function GameTile({ game, inPlay }: { game: GameDef; inPlay: number }) {
  const t = useTheme();
  const card = useCardStyle();
  const look = gameLook(game);
  return (
    <View style={[card, { flex: 1, padding: space.lg, overflow: 'hidden', justifyContent: 'space-between', gap: space.sm }]}>
      <RNText
        accessibilityElementsHidden
        importantForAccessibility="no"
        style={{ position: 'absolute', right: -6, top: -22, fontSize: 96, lineHeight: 110, color: look.color, opacity: t.dark ? 0.22 : 0.16 }}
      >
        {look.glyph}
      </RNText>
      <RNText accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 26, lineHeight: 30, color: look.color }}>
        {look.glyph}
      </RNText>
      <View style={{ gap: 2 }}>
        <RNText numberOfLines={2} style={{ fontFamily: font.display, fontSize: 20, lineHeight: 24, color: t.text }}>
          {game.name}
        </RNText>
        <Text variant="small" tone="muted">
          {playerRange(game)}
        </Text>
        <InPlay count={inPlay} />
      </View>
    </View>
  );
}

function GameRow({ game, inPlay }: { game: GameDef; inPlay: number }) {
  const t = useTheme();
  const card = useCardStyle();
  const look = gameLook(game);
  return (
    <View style={[card, { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md }]}>
      <View
        style={{ width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: t.sunken }}
      >
        <RNText accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 22, lineHeight: 26, color: look.color }}>
          {look.glyph}
        </RNText>
      </View>
      <View style={{ flex: 1 }}>
        <RNText numberOfLines={1} style={{ fontFamily: font.display, fontSize: 18, lineHeight: 23, color: t.text }}>
          {game.name}
        </RNText>
        <Text variant="small" tone="muted">
          {playerRange(game)}
        </Text>
      </View>
      <InPlay count={inPlay} />
      <Ionicons name="chevron-forward" size={18} color={t.muted} />
    </View>
  );
}

function LiveCard({ session, game }: { session: Session; game: GameDef }) {
  const t = useTheme();
  const card = useCardStyle();
  const router = useRouter();
  const { data } = useStore();
  const look = gameLook(game);
  const summary = summarize(session);
  const players = session.players.map((p) => ({ id: p.id, name: data.players.find((r) => r.id === p.id)?.name ?? p.name }));
  const started = summary.totals.some((x) => x !== 0);
  const ahead = standings(summary, players.map((p) => p.name)).filter((s) => s.leading);
  const leader = ahead.length === 1 ? ahead[0] : null;

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Continue ${game.name}. ${summary.status}. ${players.map((p) => p.name).join(', ')}`}
      onPress={() => router.push(`/session/${session.id}`)}
      style={[card, { width: 228, padding: space.lg, gap: space.md }]}
    >
      <Row style={{ justifyContent: 'space-between' }}>
        <Row style={{ gap: 6, flexShrink: 1 }}>
          <RNText style={{ fontSize: 18, lineHeight: 22, color: look.color }}>{look.glyph}</RNText>
          <RNText numberOfLines={1} style={{ fontFamily: font.display, fontSize: 18, lineHeight: 22, color: t.text, flexShrink: 1 }}>
            {game.name}
          </RNText>
        </Row>
        <Ionicons name="play-circle" size={26} color={t.accent} />
      </Row>
      <View style={{ gap: 2 }}>
        <Text variant="small" style={{ fontWeight: '700' }} numberOfLines={1}>
          {summary.status}
        </Text>
        <Text variant="small" tone="muted" numberOfLines={1}>
          {started
            ? leader
              ? `${leader.label} ${leader.seats.length > 1 ? 'lead' : 'leads'} with ${leader.total}`
              : 'Tied at the top'
            : 'Just getting started'}
        </Text>
      </View>
      <AvatarStack players={players} ring={t.card} size={28} max={5} />
    </PressableScale>
  );
}
