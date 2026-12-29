import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, Platform } from 'react-native';

import { BUILT_IN_GAMES, orderGames, tracksDealer } from './games';
import { dealerAdjustFor, summarize } from './scoring';
import { nextPlayerColor } from './theme';
import { DEFAULT_SETTINGS, applySettings } from './prefs';
import { resolveRules } from './rules';
import type { BuiltInKind, CustomRules, Data, Settings, GameDef, GameState, HouseRules, Player, Session } from './types';

const STORAGE_KEY = 'scoring-app/v1';
const EMPTY: Data = { players: [], templates: [], sessions: [] };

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

/** A new game's starting state, with a snapshot of the rules in force so later rule changes don't alter it. */
function initialState(game: GameDef, rules: HouseRules, target?: number): GameState {
  switch (game.kind) {
    case 'wizard':
      return { kind: 'wizard', rounds: [], rules: rules.wizard };
    case 'hearts':
      return { kind: 'hearts', target: target ?? rules.hearts.target, rounds: [], jacks: [], rules: rules.hearts };
    case 'cribbage':
      return { kind: 'cribbage', target: target ?? rules.cribbage.target, dealer: 0, pegs: [] };
    case 'gin':
      return { kind: 'gin', target: target ?? rules.gin.target, hands: [], rules: rules.gin };
    case 'spades':
      return { kind: 'spades', target: target ?? rules.spades.target, rounds: [], rules: rules.spades };
    case 'euchre':
      return { kind: 'euchre', target: target ?? rules.euchre.target, hands: [], rules: rules.euchre };
    case 'custom':
      return {
        kind: 'custom',
        rules: game.custom ?? { highWins: true, end: { type: 'open' }, quickAdds: [] },
        rounds: [],
      };
  }
}

/** Fill in fields added after data was first saved: avatar colours, and a dealer starting at the first seat. */
function migrate(data: Data): Data {
  const players = data.players.reduce<Player[]>(
    (done, p) => [...done, p.color === undefined ? { ...p, color: nextPlayerColor(done.map((x) => x.color)) } : p],
    [],
  );
  return {
    ...data,
    players,
    sessions: data.sessions.map((s) => (s.dealer === undefined ? { ...s, dealer: { first: 0, adjust: 0 } } : s)),
  };
}

/** Stamp the session as changed and keep finishedAt in step with the score. */
function touch(session: Session): Session {
  const now = Date.now();
  const finished = summarize(session).finished;
  return { ...session, updatedAt: now, finishedAt: finished ? (session.finishedAt ?? now) : null };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const loaded = migrate({ ...EMPTY, ...JSON.parse(raw) });
        // Applied before the first screen renders so the app doesn't flash the wrong theme.
        applySettings({ ...DEFAULT_SETTINGS, ...loaded.settings });
        setData(loaded);
      })
      .catch((err) => {
        console.error('Could not read saved data:', err);
      })
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch((err) => {
      console.error('Could not save data:', err);
    });
  }, [data, ready]);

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
