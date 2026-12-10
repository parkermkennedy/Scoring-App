import { Fraunces_600SemiBold, Fraunces_700Bold, useFonts } from '@expo-google-fonts/fraunces';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useTextScale } from '@/lib/prefs';
import { StoreProvider } from '@/lib/store';
import { font, useTheme } from '@/lib/theme';

export default function RootLayout() {
  const t = useTheme();
  const scale = useTextScale();
  // If the font fails to load the app still opens, falling back to the system font.
  const [loaded, error] = useFonts({ Fraunces_600SemiBold, Fraunces_700Bold });
  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <StoreProvider>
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
    </SafeAreaProvider>
  );
}
