import Constants from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Switch, View } from 'react-native';

import { haptic } from '@/components/motion';
import { Button, Card, Divider, Row, Screen, SectionLabel, Segmented, Text, confirmAction, confirmTwice, formatDate, goBack, notify } from '@/components/ui';
import { backupFileName, makeBackup, parseBackup } from '@/lib/backup';
import { pickBackupFile, saveBackupFile } from '@/lib/backupFile';
import { plural } from '@/lib/scoring';
import { useStore } from '@/lib/store';
import { space, useTheme } from '@/lib/theme';
import type { TextSize, ThemeChoice } from '@/lib/types';

export default function SettingsScreen() {
  const router = useRouter();
  const { data, settings, updateSettings, replaceData, clearHistory, resetAllRules, deletePlayersAndTemplates, resetEverything } = useStore();
  const [busy, setBusy] = useState(false);

  const games = data.sessions.length;
  const rulesChanged = Object.keys(data.houseRules ?? {}).length + Object.keys(data.presetRules ?? {}).length;

  const exportBackup = async () => {
    setBusy(true);
    try {
      await saveBackupFile(backupFileName(), makeBackup(data));
    } catch {
      notify('Backup failed', 'The backup file couldn’t be created. Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };

  const importBackup = async () => {
    setBusy(true);
    try {
      const text = await pickBackupFile();
      if (text === null) return;
      const backup = parseBackup(text);
      if (!backup.ok) {
        notify('Can’t restore that file', backup.error);
        return;
      }
      const { players, templates, games: savedGames, exportedAt } = backup.summary;
      confirmAction(
        'Restore this backup?',
        `It holds ${plural(players, 'player')}, ${plural(templates, 'custom template')} and ${plural(savedGames, 'game')}${
          exportedAt ? `, saved ${formatDate(exportedAt)}` : ''
        }. It replaces everything on this device now, including settings.`,
        'Restore',
        () => {
          replaceData(backup.data);
          notify('Backup restored', 'Your players, games and rules are back.');
        },
      );
    } catch {
      notify('Can’t restore that file', 'The file couldn’t be opened. Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Settings' }} />

      <SectionLabel>Appearance</SectionLabel>
      <Card>
        <Segmented<ThemeChoice>
          options={[
            { label: 'System', value: 'system' },
            { label: 'Light', value: 'light' },
            { label: 'Dark', value: 'dark' },
          ]}
          value={settings.theme}
          onChange={(theme) => updateSettings({ theme })}
        />
        <Text variant="small" tone="muted">
          {settings.theme === 'system' ? 'Follows your phone’s light or dark setting.' : `Always ${settings.theme}, whatever your phone is set to.`}
        </Text>
        <Divider />
        <Text style={{ fontWeight: '600' }}>Text size</Text>
        <Segmented<TextSize>
          options={[
            { label: 'Standard', value: 'standard' },
            { label: 'Large', value: 'large' },
            { label: 'Larger', value: 'larger' },
          ]}
          value={settings.textSize}
          onChange={(textSize) => updateSettings({ textSize })}
        />
        <Text variant="small" tone="muted">
          Makes names, scores, buttons and notes easier to read. Your phone’s own text size setting still applies too.
        </Text>
      </Card>

      <SectionLabel>While you play</SectionLabel>
      <Card>
        <Toggle
          label="Keep screen awake"
          hint="Stops the phone dimming or locking while a game is open."
          value={settings.keepAwake}
          onChange={(keepAwake) => updateSettings({ keepAwake })}
        />
        <Divider />
        <Toggle
          label="Vibration"
          hint="A light tap on buttons, scoring, dice rolls and wins."
          value={settings.haptics}
          onChange={(haptics) => updateSettings({ haptics })}
        />
        <Divider />
        <Toggle
          label="Animations"
          hint="Confetti, counting scores and tumbling dice."
          value={settings.animations}
          onChange={(animations) => updateSettings({ animations })}
        />
      </Card>

      <SectionLabel>Backup</SectionLabel>
      <Card>
        <Text tone="muted">
          Everything is stored only on this device. Save a backup file to keep it safe or move it to another phone.
        </Text>
        <Button label="Save a backup file" icon="download-outline" kind="secondary" disabled={busy} onPress={exportBackup} />
        <Button label="Restore from a backup file" icon="folder-open-outline" kind="secondary" disabled={busy} onPress={importBackup} />
      </Card>

      <SectionLabel>Reset</SectionLabel>
      <Card>
        <ResetRow
          title="Clear game history"
          detail={`Deletes ${games ? `all ${plural(games, 'saved and finished game')}` : 'saved and finished games'} and the stats built from them. Players, templates and rules stay.`}
        >
          <Button
            label="Clear history"
            kind="danger"
            compact
            disabled={games === 0}
            onPress={() =>
              confirmTwice('Clear all game history?', 'Every saved and finished game, and all player stats, will be deleted.', 'Clear history', clearHistory)
            }
          />
        </ResetRow>
        <Divider />
        <ResetRow title="Reset house rules" detail="Puts every preloaded game back to its standard rules. Games in progress keep the rules they started with.">
          <Button
            label="Reset rules"
            kind="danger"
            compact
            disabled={rulesChanged === 0}
            onPress={() => confirmTwice('Reset all house rules?', 'Every preloaded game goes back to its standard rules.', 'Reset rules', resetAllRules)}
          />
        </ResetRow>
        <Divider />
        <ResetRow
          title="Delete players and custom games"
          detail="Removes every player and every template you made, with the games played from those templates. Games of preloaded titles are kept."
        >
          <Button
            label="Delete"
            kind="danger"
            compact
            disabled={data.players.length === 0 && data.templates.length === 0}
            onPress={() =>
              confirmTwice(
                'Delete all players and custom games?',
                `${plural(data.players.length, 'player')} and ${plural(data.templates.length, 'custom template')} will be deleted.`,
                'Delete',
                deletePlayersAndTemplates,
              )
            }
          />
        </ResetRow>
      </Card>

      <Card>
        <Text variant="title">Reset application</Text>
        <Text tone="muted">
          Erases everything: players, custom games, all game history and stats, house rules and these settings. The app goes back to how it was when first installed.
        </Text>
        <Button
          label="Reset everything"
          icon="warning-outline"
          kind="danger"
          onPress={() =>
            confirmTwice(
              'Reset the whole application?',
              'All players, custom games, game history, stats, house rules and settings will be erased.',
              'Erase everything',
              () => {
                haptic('success');
                resetEverything();
                goBack(router, '/');
              },
            )
          }
        />
      </Card>

      <Text variant="small" tone="muted" style={{ textAlign: 'center' }}>
        Scorekeeper {Constants.expoConfig?.version ?? ''} · Your data never leaves this device unless you save a backup.
      </Text>
    </Screen>
  );
}

function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (value: boolean) => void }) {
  const t = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', gap: space.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontWeight: '600' }}>{label}</Text>
        <Text variant="small" tone="muted">
          {hint}
        </Text>
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: t.accent, false: t.sunken }} />
    </Row>
  );
}

function ResetRow({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text style={{ fontWeight: '600' }}>{title}</Text>
      <Text variant="small" tone="muted">
        {detail}
      </Text>
      <View style={{ alignSelf: 'flex-start' }}>{children}</View>
    </View>
  );
}
