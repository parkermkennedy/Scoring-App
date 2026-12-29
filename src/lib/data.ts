import { nextPlayerColor } from './playerColors';
import { summarize } from './scoring';
import type { Data, GameDef, GameState, HouseRules, Player, Session } from './types';
import { isRecord, isValidData } from './validate';

export const EMPTY: Data = { players: [], templates: [], sessions: [] };

/** A new game's starting state, with a snapshot of the rules in force so later rule changes don't alter it. */
export function initialState(game: GameDef, rules: HouseRules, target?: number): GameState {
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
export function migrate(data: Data): Data {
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
export function touch(session: Session): Session {
  const now = Date.now();
  const finished = summarize(session).finished;
  return { ...session, updatedAt: now, finishedAt: finished ? (session.finishedAt ?? now) : null };
}

/** Read what the app stored earlier. Throws when it is damaged, so the caller never mistakes that for "no data". */
export function parseSaved(raw: string): Data {
  const parsed: unknown = JSON.parse(raw);
  const data = isRecord(parsed) ? { ...EMPTY, ...parsed } : parsed;
  if (!isValidData(data)) throw new Error('The saved data is damaged.');
  return migrate(data);
}
