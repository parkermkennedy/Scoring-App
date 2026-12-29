import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Switch, View } from "react-native";

import {
  Button,
  Card,
  Chip,
  Field,
  NumberField,
  Row,
  Screen,
  SectionLabel,
  Segmented,
  Stepper,
  Text,
  confirmAction,
  formatSigned,
  goBack,
  toNumber,
} from "@/components/ui";
import { newId, useStore } from "@/lib/store";
import { space, useTheme } from "@/lib/theme";
import type { EndCondition, GameDef } from "@/lib/types";

type EndType = EndCondition["type"];

/** Turn "5, 10 -5" into [5, 10, -5], dropping zeros, repeats and anything that is not a number. */
function parseQuickAdds(text: string): number[] {
  const values = (text.match(/-?\d+/g) ?? [])
    .map(Number)
    .filter((n) => n !== 0 && Number.isSafeInteger(n));
  return [...new Set(values)].slice(0, 8);
}

export default function TemplateEditor() {
  // `id` edits one of the user's templates; `preset` edits the house rules of a preloaded game.
  const { id, preset } = useLocalSearchParams<{
    id?: string;
    preset?: string;
  }>();
  const router = useRouter();
  const t = useTheme();
  const { data, games, saveTemplate, savePresetRules, resetPresetRules } =
    useStore();
  const presetGame = games.find(
    (g) => g.id === preset && g.builtIn && g.kind === "custom",
  );
  const existing = presetGame ?? data.templates.find((t) => t.id === id);
  const rules = existing?.custom;

  const [name, setName] = useState(existing?.name ?? "");
  const [blurb, setBlurb] = useState(existing?.blurb ?? "");
  const [highWins, setHighWins] = useState(rules?.highWins ?? true);
  const [endType, setEndType] = useState<EndType>(rules?.end.type ?? "target");
  const [targetValue, setTargetValue] = useState(
    String(rules?.end.type === "target" ? rules.end.value : 100),
  );
  const [roundsValue, setRoundsValue] = useState(
    String(rules?.end.type === "rounds" ? rules.end.value : 10),
  );
  const [minPlayers, setMinPlayers] = useState(existing?.minPlayers ?? 2);
  const [maxPlayers, setMaxPlayers] = useState(existing?.maxPlayers ?? 6);
  const [trackDealer, setTrackDealer] = useState(rules?.trackDealer !== false);
  const [quickText, setQuickText] = useState(
    (rules?.quickAdds ?? []).join(", "),
  );

  const quickAdds = parseQuickAdds(quickText);
  const endValue =
    endType === "target" ? toNumber(targetValue) : toNumber(roundsValue);
  const valid = name.trim().length > 0 && (endType === "open" || endValue > 0);

  const save = () => {
    const end: EndCondition =
      endType === "open"
        ? { type: "open" }
        : { type: endType, value: endValue };
    if (presetGame) {
      // Keeps the parts of the preset this screen doesn't edit, such as its per-round reminders.
      savePresetRules(presetGame.id, {
        ...presetGame.custom,
        highWins,
        end,
        quickAdds,
        trackDealer,
      });
      goBack(router, `/game/${presetGame.id}`);
      return;
    }
    const def: GameDef = {
      id: existing?.id ?? newId(),
      name: name.trim(),
      kind: "custom",
      builtIn: false,
      minPlayers,
      maxPlayers,
      blurb: blurb.trim(),
      custom: { highWins, end, quickAdds, trackDealer },
    };
    saveTemplate(def);
    goBack(router, "/");
  };

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: presetGame
            ? `${presetGame.name} house rules`
            : existing
              ? "Edit template"
              : "New game template",
        }}
      />

      {presetGame ? (
        <Text tone="muted" style={{ marginHorizontal: space.xs }}>
          Play it your way. Changes apply to new games; games already started
          keep the rules they began with.
        </Text>
      ) : null}

      {presetGame ? null : (
        <>
          <SectionLabel>Game</SectionLabel>
          <Card>
            <Field
              accessibilityLabel="Game name"
              placeholder="Game name"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              maxLength={30}
            />
            <Field
              accessibilityLabel="Short description"
              placeholder="Short description (optional)"
              value={blurb}
              onChangeText={setBlurb}
              maxLength={60}
            />
          </Card>
        </>
      )}

      <SectionLabel>Who wins</SectionLabel>
      <Segmented
        options={[
          { label: "Highest score", value: "high" },
          { label: "Lowest score", value: "low" },
        ]}
        value={highWins ? "high" : "low"}
        onChange={(v) => setHighWins(v === "high")}
      />

      <SectionLabel>When the game ends</SectionLabel>
      <Card>
        <Segmented<EndType>
          options={[
            { label: "Target", value: "target" },
            { label: "Rounds", value: "rounds" },
            { label: "Open", value: "open" },
          ]}
          value={endType}
          onChange={setEndType}
        />
        {endType === "target" ? (
          <Row style={{ justifyContent: "space-between" }}>
            <Text style={{ flex: 1 }}>
              {highWins
                ? "First player to reach this score wins"
                : "Ends when a player reaches this score; lowest wins"}
            </Text>
            <NumberField
              label="Target score"
              value={targetValue}
              onChangeText={setTargetValue}
            />
          </Row>
        ) : null}
        {endType === "rounds" ? (
          <Row style={{ justifyContent: "space-between" }}>
            <Text style={{ flex: 1 }}>Number of rounds</Text>
            <NumberField
              label="Number of rounds"
              value={roundsValue}
              onChangeText={setRoundsValue}
            />
          </Row>
        ) : null}
        {endType === "open" ? (
          <Text tone="muted">
            Keep adding rounds and end the game whenever you like.
          </Text>
        ) : null}
      </Card>

      {presetGame ? null : (
        <>
          <SectionLabel>Players</SectionLabel>
          <Card>
            <Row style={{ justifyContent: "space-between" }}>
              <Text>At least</Text>
              <Stepper
                label="minimum players"
                value={minPlayers}
                min={1}
                max={12}
                onChange={(v) => {
                  setMinPlayers(v);
                  if (v > maxPlayers) setMaxPlayers(v);
                }}
              />
            </Row>
            <Row style={{ justifyContent: "space-between" }}>
              <Text>At most</Text>
              <Stepper
                label="maximum players"
                value={maxPlayers}
                min={1}
                max={12}
                onChange={(v) => {
                  setMaxPlayers(v);
                  if (v < minPlayers) setMinPlayers(v);
                }}
              />
            </Row>
          </Card>
        </>
      )}

      <SectionLabel>Dealer</SectionLabel>
      <Card>
        <Row style={{ justifyContent: "space-between" }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontWeight: "600" }}>Track who deals</Text>
            <Text variant="small" tone="muted">
              Shows a dealer marker that passes to the next player each round.
              Turn off for games with no dealer.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Track who deals"
            value={trackDealer}
            onValueChange={setTrackDealer}
            trackColor={{ true: t.accent, false: t.sunken }}
          />
        </Row>
      </Card>

      <SectionLabel>Quick-add buttons</SectionLabel>
      <Card>
        <Text tone="muted">
          Point values you enter often become one-tap buttons while scoring.
        </Text>
        <Field
          accessibilityLabel="Quick-add point values, separated by commas"
          placeholder="e.g. 5, 10, 25, -5"
          value={quickText}
          onChangeText={setQuickText}
          keyboardType="numbers-and-punctuation"
        />
        {quickAdds.length > 0 ? (
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}
          >
            {quickAdds.map((q) => (
              <Chip key={q} label={formatSigned(q)} />
            ))}
          </View>
        ) : null}
      </Card>

      <Button
        label={
          presetGame
            ? "Save house rules"
            : existing
              ? "Save changes"
              : "Add to catalog"
        }
        disabled={!valid}
        onPress={save}
      />
      {presetGame && data.presetRules?.[presetGame.id] ? (
        <Button
          label="Reset to standard rules"
          icon="refresh"
          kind="secondary"
          onPress={() =>
            confirmAction(
              `Reset ${presetGame.name} to standard rules?`,
              "Your house rules for this game will be cleared.",
              "Reset",
              () => {
                resetPresetRules(presetGame.id);
                goBack(router, `/game/${presetGame.id}`);
              },
            )
          }
        />
      ) : null}
      {existing && !presetGame ? (
        <Text variant="small" tone="muted" style={{ textAlign: "center" }}>
          Changes apply to new games. Games already started keep their rules.
        </Text>
      ) : null}
    </Screen>
  );
}
