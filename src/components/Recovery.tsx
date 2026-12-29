import { useState } from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { appStorage } from '@/lib/appStorage';
import { saveBackupFile } from '@/lib/backupFile';
import { space, useTheme } from '@/lib/theme';

import { Button, Text, confirmTwice, notify } from './ui';

/**
 * Shown when the saved data can't be loaded or a screen crashes. It must work without the store,
 * and it never changes what is saved unless the user chooses to erase it.
 */
export function Recovery({ title, body, onRetry }: { title: string; body: string; onRetry: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  const saveCopy = async () => {
    setBusy(true);
    try {
      const raw = await appStorage.readRaw();
      if (raw) await saveBackupFile('scorekeeper-recovered-data.json', raw);
      else notify('Nothing to save', 'There is no saved data on this device.');
    } catch {
      notify('Couldn’t save a copy', 'The saved data couldn’t be read. Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };

  const startFresh = async () => {
    try {
      await appStorage.erase();
      onRetry();
    } catch {
      notify('Couldn’t erase the data', 'Nothing was changed. Try again.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'center',
        gap: space.lg,
        padding: space.xl,
        paddingTop: insets.top + space.xl,
        paddingBottom: insets.bottom + space.xl,
        width: '100%',
        maxWidth: 640,
        alignSelf: 'center',
      }}
    >
      <Text variant="heading">{title}</Text>
      <Text tone="muted">{body}</Text>
      <Button label="Try again" icon="refresh" onPress={onRetry} />
      <Button label="Save a copy of my data" icon="download-outline" kind="secondary" disabled={busy} onPress={saveCopy} />
      <Button
        label="Erase and start fresh"
        icon="warning-outline"
        kind="danger"
        onPress={() =>
          confirmTwice('Erase all saved data?', 'All players, games, stats, house rules and settings on this device will be deleted.', 'Erase everything', startFresh)
        }
      />
    </ScrollView>
  );
}
