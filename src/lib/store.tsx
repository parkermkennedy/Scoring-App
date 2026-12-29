import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Appearance, Platform } from 'react-native';

import { appStorage } from './appStorage';
import { EMPTY, initialState, migrate, touch } from './data';
import { BUILT_IN_GAMES, orderGames, tracksDealer } from './games';
import { dealerAdjustFor } from './scoring';
import { nextPlayerColor } from './playerColors';
import { DEFAULT_SETTINGS, applySettings } from './prefs';
import { resolveRules } from './rules';
import type { BuiltInKind, CustomRules, Data, Settings, GameDef, GameState, HouseRules, Player, Session } from './types';

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

type Store = {
  ready: boolean;
  data: Data;
  games: GameDef[];
  /** App preferences with defaults filled in. */
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
  /** Save the order of games on the home screen. */
  setGameOrder: (ids: string[]) => void;
  /** Replace everything on the device with a restored backup. */
  replaceData: (data: Data) => void;
  /** Delete every saved and finished game. Players, templates and rules stay. */
  clearHistory: () => void;
  /** Put every game back to its standard rules. */
  resetAllRules: () => void;
  /** Delete all players and custom templates, with the games played from those templates. */
  deletePlayersAndTemplates: () => void;
  /** Erase everything, settings included. */
  resetEverything: () => void;
  /** Rules for the built-in games: the standard ones with the user's changes applied. */
  rules: HouseRules;
  setHouseRules: <K extends BuiltInKind>(kind: K, rules: HouseRules[K]) => void;
  /** Put one built-in game back to its standard rules. */
  resetHouseRules: (kind: BuiltInKind) => void;
  addPlayer: (name: string) => string;
  renamePlayer: (id: string, name: string) => void;
  removePlayer: (id: string) => void;
  /** House rules for a preloaded round-total game such as Five Crowns. */
  savePresetRules: (gameId: string, rules: CustomRules) => void;
  resetPresetRules: (gameId: string) => void;
  saveTemplate: (def: GameDef) => void;
  deleteTemplate: (id: string) => void;
  createSession: (game: GameDef, players: Player[], options?: { target?: number; firstDealer?: number }) => string;
  /** Mark the player in this seat as the current dealer. */
  setDealer: (sessionId: string, seat: number) => void;
  updateState: (sessionId: string, fn: (state: GameState) => GameState) => void;
  setEnded: (sessionId: string, ended: boolean) => void;
  deleteSession: (sessionId: string) => void;
};

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({
  children,
  renderLoadFailure,
  onSaveFailed,
}: {
  children: ReactNode;
  /** Shown in place of the app when the saved data can't be read. Nothing is saved while it is up. */
  renderLoadFailure: (retry: () => void) => ReactNode;
  /** Called when changes stop reaching the device's storage; once per run of failures. */
  onSaveFailed: () => void;
}) {
  const [data, setData] = useState<Data>(EMPTY);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const saveFailing = useRef(false);
  const ready = phase === 'ready';

  useEffect(() => {
    appStorage
      .load()
      .then((loaded) => {
        // Applied before the first screen renders so the app doesn't flash the wrong theme.
        applySettings({ ...DEFAULT_SETTINGS, ...loaded.settings });
        setData(loaded);
        setPhase('ready');
      })
      .catch((err) => {
        console.error('Could not read saved data:', err);
        setPhase('failed');
      });
  }, [attempt]);

  useEffect(() => {
    if (!ready) return;
    appStorage
      .save(data)
      .then(() => {
        saveFailing.current = false;
      })
      .catch((err) => {
        console.error('Could not save data:', err);
        if (saveFailing.current) return;
        saveFailing.current = true;
        onSaveFailed();
      });
  }, [data, ready, onSaveFailed]);

  const actions = useMemo(() => {
    const mapSession = (id: string, fn: (s: Session) => Session) =>
      setData((d) => ({ ...d, sessions: d.sessions.map((s) => (s.id === id ? touch(fn(s)) : s)) }));

    return {
      addPlayer: (name: string) => {
        const id = newId();
        setData((d) => ({
          ...d,
          players: [...d.players, { id, name: name.trim(), color: nextPlayerColor(d.players.map((p) => p.color)) }],
        }));
        return id;
      },
      renamePlayer: (id: string, name: string) =>
        setData((d) => ({
          ...d,
          players: d.players.map((p) => (p.id === id ? { ...p, name: name.trim() } : p)),
        })),
      removePlayer: (id: string) =>
        setData((d) => ({ ...d, players: d.players.filter((p) => p.id !== id) })),
      setGameOrder: (ids: string[]) => setData((d) => ({ ...d, gameOrder: ids })),
      updateSettings: (patch: Partial<Settings>) => setData((d) => ({ ...d, settings: { ...d.settings, ...patch } })),
      replaceData: (next: Data) => setData(migrate({ ...EMPTY, ...next })),
      clearHistory: () => setData((d) => ({ ...d, sessions: [] })),
      resetAllRules: () => setData((d) => ({ ...d, houseRules: {}, presetRules: {} })),
      deletePlayersAndTemplates: () =>
        setData((d) => {
          const custom = new Set(d.templates.map((t) => t.id));
          return { ...d, players: [], templates: [], sessions: d.sessions.filter((s) => !custom.has(s.gameId)) };
        }),
      resetEverything: () => setData(EMPTY),
      setHouseRules: <K extends BuiltInKind>(kind: K, rules: HouseRules[K]) =>
        setData((d) => ({ ...d, houseRules: { ...d.houseRules, [kind]: rules } })),
      resetHouseRules: (kind: BuiltInKind) =>
        setData((d) => {
          const rest = { ...d.houseRules };
          delete rest[kind];
          return { ...d, houseRules: rest };
        }),
      savePresetRules: (gameId: string, rules: CustomRules) =>
        setData((d) => ({ ...d, presetRules: { ...d.presetRules, [gameId]: rules } })),
      resetPresetRules: (gameId: string) =>
        setData((d) => {
          const rest = { ...d.presetRules };
          delete rest[gameId];
          return { ...d, presetRules: rest };
        }),
      saveTemplate: (def: GameDef) =>
        setData((d) => ({
          ...d,
          templates: d.templates.some((t) => t.id === def.id)
            ? d.templates.map((t) => (t.id === def.id ? def : t))
            : [...d.templates, def],
        })),
      deleteTemplate: (id: string) =>
        setData((d) => ({
          ...d,
          templates: d.templates.filter((t) => t.id !== id),
          sessions: d.sessions.filter((s) => s.gameId !== id),
        })),
      createSession: (game: GameDef, players: Player[], options?: { target?: number; firstDealer?: number }) => {
        const now = Date.now();
        const id = newId();
        setData((d) => {
          const session: Session = {
            id,
            gameId: game.id,
            players,
            createdAt: now,
            updatedAt: now,
            finishedAt: null,
            endedManually: false,
            dealer: tracksDealer(game) ? { first: options?.firstDealer ?? 0, adjust: 0 } : null,
            state: initialState(game, resolveRules(d.houseRules), options?.target),
          };
          return { ...d, sessions: [session, ...d.sessions] };
        });
        return id;
      },
      updateState: (sessionId: string, fn: (state: GameState) => GameState) =>
        mapSession(sessionId, (s) => ({ ...s, state: fn(s.state) })),
      setDealer: (sessionId: string, seat: number) =>
        mapSession(sessionId, (s) =>
          s.dealer ? { ...s, dealer: { ...s.dealer, adjust: dealerAdjustFor(s, seat) } } : s,
        ),
      setEnded: (sessionId: string, ended: boolean) =>
        mapSession(sessionId, (s) => ({ ...s, endedManually: ended })),
      deleteSession: (sessionId: string) =>
        setData((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== sessionId) })),
    };
  }, []);

  const games = useMemo(
    () =>
      orderGames(
        [
          // Preloaded round-total games use the user's edited rules when they have any.
          ...BUILT_IN_GAMES.map((g) => (g.custom && data.presetRules?.[g.id] ? { ...g, custom: data.presetRules[g.id] } : g)),
          ...data.templates,
        ],
        data.gameOrder,
      ),
    [data.templates, data.presetRules, data.gameOrder],
  );
  const rules = useMemo(() => resolveRules(data.houseRules), [data.houseRules]);
  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...data.settings }), [data.settings]);
  useEffect(() => {
    applySettings(settings);
    // Also tells the system, so the keyboard and native dialogs match the chosen theme.
    if (Platform.OS !== 'web') Appearance.setColorScheme(settings.theme === 'system' ? 'unspecified' : settings.theme);
  }, [settings]);

  const store = useMemo(
    () => ({ ready, data, games, rules, settings, ...actions }),
    [ready, data, games, rules, settings, actions],
  );

  // Screens read saved data when they first mount, so hold them back until it has loaded.
  if (phase === 'failed') {
    return renderLoadFailure(() => {
      setPhase('loading');
      setAttempt((n) => n + 1);
    });
  }
  if (!ready) return null;

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}

/** Current names for a session's players: roster renames apply, removed players keep their old name. */
export function useSessionNames(session: Session | undefined): string[] {
  const { data } = useStore();
  return useMemo(
    () =>
      (session?.players ?? []).map(
        (p) => data.players.find((r) => r.id === p.id)?.name ?? p.name,
      ),
    [session?.players, data.players],
  );
}
