import { summarize } from './scoring';
import type { Session } from './types';

export type Outcome = 'win' | 'tie' | 'loss';

export type GameRecord = {
  gameId: string;
  played: number;
  wins: number;
  ties: number;
  winRate: number;
  /** Best and average final score. "Best" is the lowest when low scores win. */
  best: number;
  average: number;
};

export type HeadToHead = {
  opponentId: string;
  /** Name as it was in the most recent shared game, for opponents no longer on the roster. */
  opponentName: string;
  games: number;
  /** Shared games this player won outright or tied for the win while the opponent did not. */
  wins: number;
  /** Shared games the opponent won while this player did not. */
  losses: number;
};

export type PlayerStats = {
  played: number;
  wins: number;
  ties: number;
  losses: number;
  /** 0 to 1. Only outright wins count. */
  winRate: number;
  currentStreak: number;
  longestStreak: number;
  /** Oldest first, at most the last ten games. */
  recent: { outcome: Outcome; gameId: string; sessionId: string }[];
  byGame: GameRecord[];
  headToHead: HeadToHead[];
};

/**
 * Everything shown on a player's page. Only games that reached their own end condition count;
 * games stopped early with "End game now" are left out.
 */
export function playerStats(playerId: string, sessions: Session[]): PlayerStats {
  const results = sessions
    .filter((s) => s.players.some((p) => p.id === playerId))
    .map((session) => ({ session, summary: summarize(session) }))
    .filter((r) => r.summary.natural)
    .sort((a, b) => (a.session.finishedAt ?? 0) - (b.session.finishedAt ?? 0))
    .map(({ session, summary }) => {
      const seat = session.players.findIndex((p) => p.id === playerId);
      const won = summary.winners.includes(seat);
      // A win shared only with your own partner is still a win; sharing it with another side is a tie.
      const side = summary.sides.find((seats) => seats.includes(seat)) ?? [seat];
      const shared = summary.winners.some((w) => !side.includes(w));
      const outcome: Outcome = !won ? 'loss' : shared ? 'tie' : 'win';
      return { session, summary, seat, won, outcome, score: summary.totals[seat] };
    });

  const count = (o: Outcome) => results.filter((r) => r.outcome === o).length;
  const wins = count('win');

  let longestStreak = 0;
  let run = 0;
  for (const r of results) {
    run = r.outcome === 'win' ? run + 1 : 0;
    longestStreak = Math.max(longestStreak, run);
  }

  const games = new Map<string, typeof results>();
  for (const r of results) games.set(r.session.gameId, [...(games.get(r.session.gameId) ?? []), r]);
  const byGame = [...games.entries()]
    .map(([gameId, rs]): GameRecord => {
      const scores = rs.map((r) => r.score);
      const gameWins = rs.filter((r) => r.outcome === 'win').length;
      return {
        gameId,
        played: rs.length,
        wins: gameWins,
        ties: rs.filter((r) => r.outcome === 'tie').length,
        winRate: gameWins / rs.length,
        best: rs[0].summary.highWins ? Math.max(...scores) : Math.min(...scores),
        average: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      };
    })
    .sort((a, b) => b.played - a.played);

  const rivals = new Map<string, HeadToHead>();
  for (const r of results) {
    r.session.players.forEach((opponent, seat) => {
      if (opponent.id === playerId) return;
      const theyWon = r.summary.winners.includes(seat);
      const h = rivals.get(opponent.id) ?? { opponentId: opponent.id, opponentName: opponent.name, games: 0, wins: 0, losses: 0 };
      rivals.set(opponent.id, {
        ...h,
        opponentName: opponent.name,
        games: h.games + 1,
        wins: h.wins + (r.won && !theyWon ? 1 : 0),
        losses: h.losses + (theyWon && !r.won ? 1 : 0),
      });
    });
  }

  return {
    played: results.length,
    wins,
    ties: count('tie'),
    losses: count('loss'),
    winRate: results.length ? wins / results.length : 0,
    currentStreak: run,
    longestStreak,
    recent: results.slice(-10).map((r) => ({ outcome: r.outcome, gameId: r.session.gameId, sessionId: r.session.id })),
    byGame,
    headToHead: [...rivals.values()].sort((a, b) => b.games - a.games),
  };
}
