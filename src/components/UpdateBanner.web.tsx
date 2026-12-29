import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { watchForUpdate } from '@/lib/offline';
import { space, useTheme } from '@/lib/theme';

import { Button, Text } from './ui';

/**
 * Turns on offline support for the web app, and offers a new version once it has downloaded.
 * It takes its own space below the page so it never covers a score button.
 */
export function UpdateBanner() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [refresh, setRefresh] = useState<(() => void) | null>(null);
  useEffect(() => watchForUpdate((apply) => setRefresh(() => apply)), []);

  if (!refresh) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{
        gap: space.sm,
        paddingTop: space.md,
        paddingHorizontal: space.lg,
        paddingBottom: insets.bottom + space.md,
        backgroundColor: t.card,
        borderTopWidth: 1,
        borderTopColor: t.border,
      }}
    >
      <Text style={{ fontWeight: '700' }}>Update available</Text>
      <Text variant="small" tone="muted">
        Saved rounds are kept. Finish any round you’re entering before you refresh.
      </Text>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label="Refresh" icon="refresh" compact onPress={refresh} />
        <Button label="Later" kind="ghost" compact onPress={() => setRefresh(null)} />
      </View>
    </View>
  );
}
