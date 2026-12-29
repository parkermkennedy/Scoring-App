import { Fraunces_600SemiBold, Fraunces_700Bold, useFonts } from '@expo-google-fonts/fraunces';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Recovery } from '@/components/Recovery';
import { UpdateBanner } from '@/components/UpdateBanner';
import { notify } from '@/components/ui';
import { useTextScale } from '@/lib/prefs';
import { StoreProvider } from '@/lib/store';
import { font, useTheme } from '@/lib/theme';

const saveFailed = () =>
  notify('Scores aren’t being saved', 'This device couldn’t store your latest changes, so they may be lost when the app closes. Check that it has free space.');

/** Catches a crash on any screen. The store is unmounted here, so retrying reloads what was last saved. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    console.error('A screen crashed:', error);
  }, [error]);
  return (
    <>
      <Recovery
        title="Something went wrong"
        body="Scorekeeper hit a problem it couldn’t recover from. Your saved games haven’t been changed. If trying again doesn’t help, save a copy of your data before starting fresh."
        onRetry={retry}
      />
      {/* A newer version may be the fix, so it has to be reachable from here too. */}
      <UpdateBanner />
    </>
  );
}

export default function RootLayout() {
  const t = useTheme();
  const scale = useTextScale();
  // If the font fails to load the app still opens, falling back to the system font.
  const [loaded, error] = useFonts({ Fraunces_600SemiBold, Fraunces_700Bold });
  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <StoreProvider
        onSaveFailed={saveFailed}
        renderLoadFailure={(retry) => (
          <Recovery
            title="Your saved games couldn’t be opened"
            body="Nothing has been deleted or changed. Try again first. If that doesn’t work, save a copy of your data before starting fresh."
            onRetry={retry}
          />
        )}
      >
        <StatusBar style={t.dark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: t.bg },
            headerTintColor: t.accent,
            headerTitleStyle: { color: t.text, fontFamily: font.display, fontSize: 20 * scale },
            headerShadowVisible: false,
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: t.bg },
          }}
        />
      </StoreProvider>
      <UpdateBanner />
    </SafeAreaProvider>
  );
}
