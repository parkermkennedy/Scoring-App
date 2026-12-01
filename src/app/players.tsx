import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { PressableScale, Rise } from '@/components/motion';
import { Avatar, Button, Card, EmptyState, Field, Row, Screen, SectionLabel, Text, formatPercent, useCardStyle } from '@/components/ui';
import { plural } from '@/lib/scoring';
import { playerStats } from '@/lib/stats';
import { useStore } from '@/lib/store';
import { space, useTheme } from '@/lib/theme';

export default function Players() {
  const t = useTheme();
  const card = useCardStyle();
  const router = useRouter();
  const { data, addPlayer } = useStore();
  const [name, setName] = useState('');

  const stats = useMemo(
    () => new Map(data.players.map((p) => [p.id, playerStats(p.id, data.sessions)])),
    [data.players, data.sessions],
  );

  const add = () => {
    if (!name.trim()) return;
    addPlayer(name);
    setName('');
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Players' }} />

      <Card>
        <Row>
          <Field
            accessibilityLabel="New player name"
            placeholder="Add a player"
            value={name}
            onChangeText={setName}
            onSubmitEditing={add}
            submitBehavior="submit"
            returnKeyType="done"
            autoCapitalize="words"
            maxLength={24}
            style={{ flex: 1 }}
          />
          <Button label="Add" icon="add" compact onPress={add} disabled={!name.trim()} style={{ minHeight: 46 }} />
        </Row>
      </Card>

      {data.players.length === 0 ? (
        <EmptyState
          icon="people"
          title="Who’s playing?"
          body="Add everyone once. You’ll pick who’s in and where they sit each time you start a game, and their stats build up here."
        />
      ) : (
        <>
          <SectionLabel>Tap a player for their stats</SectionLabel>
          <View style={{ gap: space.sm }}>
            {data.players.map((p, i) => {
              const s = stats.get(p.id)!;
              return (
                <Rise key={p.id} index={i}>
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name}. ${s.played ? `${plural(s.played, 'game')} played, ${formatPercent(s.winRate)} won` : 'No finished games yet'}. View stats`}
                    scaleTo={0.98}
                    onPress={() => router.push(`/player/${p.id}`)}
                    style={[card, { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md }]}
                  >
                    <Avatar id={p.id} name={p.name} size={46} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="title" numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text variant="small" tone="muted">
                        {s.played ? `${plural(s.played, 'game')} · ${plural(s.wins, 'win')}` : 'No finished games yet'}
                      </Text>
                    </View>
                    {s.played ? (
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text variant="heading">{formatPercent(s.winRate)}</Text>
                        <Text variant="small" tone="muted">
                          wins
                        </Text>
                      </View>
                    ) : null}
                    <Ionicons name="chevron-forward" size={18} color={t.muted} />
                  </PressableScale>
                </Rise>
              );
            })}
          </View>
        </>
      )}
    </Screen>
  );
}
