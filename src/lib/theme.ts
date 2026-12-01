import { useColorScheme } from 'react-native';

import { useAppliedSettings } from './prefs';

const light = {
  dark: false,
  // Warm paper surfaces
  bg: '#F3EEE3',
  card: '#FFFDF8',
  sunken: '#E9E2D3',
  text: '#20251F',
  muted: '#6B665A',
  border: '#DDD4C2',
  // Felt green: the main accent and the "table" panels
  accent: '#1E6B4F',
  onAccent: '#FFFDF8',
  accentSoft: '#DCEBE2',
  felt: '#1F6A4E',
  feltDeep: '#17523C',
  onFelt: '#F7F2E6',
  onFeltMuted: 'rgba(247,242,230,0.72)',
  feltLine: 'rgba(247,242,230,0.16)',
  danger: '#B4321F',
  dangerSoft: '#F9E4DE',
  gold: '#8A5E0C',
  goldSoft: '#F8ECCB',
  goldBright: '#E3B341',
  cardFace: '#FFFDF8',
  cardRed: '#C0392B',
  cardBlack: '#20251F',
  scrim: 'rgba(20,24,20,0.5)',
  shadow: 'rgba(60,48,20,0.12)',
};

const dark: Theme = {
  dark: true,
  bg: '#0F1512',
  card: '#18201C',
  sunken: '#232D28',
  text: '#F2EEE4',
  muted: '#A19D91',
  border: '#2D3832',
  accent: '#58BD97',
  onAccent: '#0B1A14',
  accentSoft: '#1C3329',
  felt: '#1A5740',
  feltDeep: '#12402F',
  onFelt: '#F7F2E6',
  onFeltMuted: 'rgba(247,242,230,0.7)',
  feltLine: 'rgba(247,242,230,0.14)',
  danger: '#F28B7D',
  dangerSoft: '#3B201B',
  gold: '#E8BC5A',
  goldSoft: '#35290C',
  goldBright: '#E3B341',
  cardFace: '#F7F2E6',
  cardRed: '#C0392B',
  cardBlack: '#20251F',
  scrim: 'rgba(0,0,0,0.62)',
  shadow: 'rgba(0,0,0,0.4)',
};

export type Theme = typeof light;

/** The palette in use: the user's choice in Settings, or the phone's own light/dark setting. */
export function useTheme(): Theme {
  const system = useColorScheme();
  const { theme } = useAppliedSettings();
  const wantsDark = theme === 'system' ? system === 'dark' : theme === 'dark';
  return wantsDark ? dark : light;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 18, xl: 26, pill: 999 };

/** Display serif for headings and scores; body text stays in the system font. */
export const font = {
  display: 'Fraunces_700Bold',
  displaySoft: 'Fraunces_600SemiBold',
};

/** Avatar colours. Each keeps white initials legible in both themes. */
const PLAYER_COLORS = ['#C8553D', '#2F7D8C', '#A66A12', '#6B5CA5', '#3E8757', '#B8447A', '#4A6FA5', '#7A6240'];

/**
 * A player's avatar colour. Uses their assigned palette slot when known, and otherwise
 * (a player since removed from the roster) a stable pick derived from their id.
 */
export function playerColor(id: string, slot?: number): string {
  if (slot !== undefined) return PLAYER_COLORS[slot % PLAYER_COLORS.length];
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return PLAYER_COLORS[hash % PLAYER_COLORS.length];
}

/** The first palette slot nobody on the roster is using, cycling once all are taken. */
export function nextPlayerColor(taken: (number | undefined)[]): number {
  for (let slot = 0; slot < PLAYER_COLORS.length; slot++) if (!taken.includes(slot)) return slot;
  return taken.length % PLAYER_COLORS.length;
}

export const CONFETTI_COLORS = ['#E3B341', '#C8553D', '#2F7D8C', '#F7F2E6', '#58BD97', '#B8447A'];
