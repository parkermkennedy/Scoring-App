import { STANDARD_RULES } from './rules';
import type {
  CribbageState,
  CustomState,
  EuchreHand,
  EuchreRules,
  EuchreState,
  GameState,
  GinHand,
  GinRules,
  GinState,
  HeartsRules,
  HeartsState,
  Session,
  SpadesRound,
  SpadesRules,
  SpadesState,
  WizardRules,
  WizardState,
} from './types';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const zeros = (n: number) => Array.from({ length: n }, () => 0);

/** Indices of the players with the best total. */
export function leaders(totals: number[], highWins: boolean): number[] {
  if (totals.length === 0) return [];
  const best = highWins ? Math.max(...totals) : Math.min(...totals);
  return totals.flatMap((t, i) => (t === best ? [i] : []));
}

// ---------- Wizard ----------

export const WIZARD_DECK = 60;
export const wizardTotalRounds = (players: number) => Math.floor(WIZARD_DECK / players);

export function wizardRoundScore(bid: number, tricks: number, rules: WizardRules = STANDARD_RULES.wizard): number {
  return bid === tricks ? rules.exactBase + rules.perTrick * tricks : -rules.missPerTrick * Math.abs(bid - tricks);
}

/** The round being played (1-based) and whether it is waiting on bids or tricks. */
export function wizardProgress(state: WizardState): { round: number; phase: 'bid' | 'tricks' } {
  const last = state.rounds[state.rounds.length - 1];
  if (last && last.tricks === null) return { round: state.rounds.length, phase: 'tricks' };
  return { round: state.rounds.length + 1, phase: 'bid' };
}

export function wizardTotals(state: WizardState, players: number): number[] {
  const totals = zeros(players);
  for (const r of state.rounds) {
    if (!r.tricks) continue;
    r.tricks.forEach((t, i) => (totals[i] += wizardRoundScore(r.bids[i], t, state.rules)));
  }
  return totals;
}

// ---------- Hearts ----------

export const HEARTS_ROUND_POINTS = 26;
export const JACK_OF_DIAMONDS_BONUS = 10;

/** Index of the player who shot the moon this round, or -1. */
export const heartsMoonShooter = (taken: number[]) => taken.indexOf(HEARTS_ROUND_POINTS);

/**
 * Points added to each player's score for a round: the moon rule first,
 * then 10 off for whoever took the jack of diamonds when that rule is on.
 */
export function heartsRoundScores(
  taken: number[],
  rules: HeartsRules = STANDARD_RULES.hearts,
  jack: number | null = null,
): number[] {
  const shooter = heartsMoonShooter(taken);
  let scores = taken;
  if (shooter !== -1) {
    scores =
      rules.moon === 'add'
        ? taken.map((_, i) => (i === shooter ? 0 : HEARTS_ROUND_POINTS))
        : taken.map((_, i) => (i === shooter ? -HEARTS_ROUND_POINTS : 0));
  }
  if (!rules.jackOfDiamonds || jack === null) return scores;
  return scores.map((p, i) => (i === jack ? p - JACK_OF_DIAMONDS_BONUS : p));
}

export const heartsRoundValid = (taken: number[]) =>
  taken.every((p) => Number.isInteger(p) && p >= 0) && sum(taken) === HEARTS_ROUND_POINTS;

export function heartsTotals(state: HeartsState, players: number): number[] {
  const rules = state.rules ?? STANDARD_RULES.hearts;
  const totals = zeros(players);
  state.rounds.forEach((taken, r) => {
    heartsRoundScores(taken, rules, state.jacks?.[r] ?? null).forEach((p, i) => {
      totals[i] += p;
      // Checked after each round, so a player can only be sent back once per round.
      if (rules.resetOnExact && p !== 0 && totals[i] === state.target) totals[i] = Math.floor(state.target / 2);
    });
  });
  return totals;
}

// ---------- Cribbage ----------

export function cribbageTotals(state: CribbageState, players: number): number[] {
  const totals = zeros(players);
  for (const p of state.pegs) totals[p.player] = Math.min(state.target, totals[p.player] + p.points);
  return totals;
}

/** Skunk lines scale with the target: 91 and 61 on a 121 board. */
export function cribbageSkunk(score: number, target: number): 'double' | 'skunk' | null {
  if (score < Math.ceil(target / 2)) return 'double';
  if (score < Math.ceil((target * 3) / 4)) return 'skunk';
  return null;
}

// ---------- Gin Rummy ----------

export type GinResult = { winner: number; points: number; label: string; undercut: boolean };

export function ginHandResult(hand: GinHand, rules: GinRules = STANDARD_RULES.gin): GinResult {
  const opponent = 1 - hand.knocker;
  if (hand.type === 'bigGin') {
    return { winner: hand.knocker, points: rules.bigGinBonus + hand.opponentDeadwood, label: 'Big gin', undercut: false };
  }
  if (hand.type === 'gin') {
    return { winner: hand.knocker, points: rules.ginBonus + hand.opponentDeadwood, label: 'Gin', undercut: false };
  }
  if (hand.opponentDeadwood <= hand.knockerDeadwood) {
    return {
      winner: opponent,
      points: hand.knockerDeadwood - hand.opponentDeadwood + rules.undercutBonus,
      label: 'Undercut',
      undercut: true,
    };
  }
  return {
    winner: hand.knocker,
    points: hand.opponentDeadwood - hand.knockerDeadwood,
    label: 'Knock',
    undercut: false,
  };
}

export type GinBreakdown = {
  base: number[];
  handsWon: number[];
  boxBonus: number[];
  gameBonus: number[];
  final: number[];
  reachedTarget: boolean;
};

export function ginBreakdown(state: GinState): GinBreakdown {
  const rules = state.rules ?? STANDARD_RULES.gin;
  const base = [0, 0];
  const handsWon = [0, 0];
  for (const h of state.hands) {
    const r = ginHandResult(h, rules);
    base[r.winner] += r.points;
    handsWon[r.winner] += 1;
  }
  const reachedTarget = base.some((b) => b >= state.target);
  const boxBonus = [0, 0];
  const gameBonus = [0, 0];
  if (reachedTarget) {
    const winner = base[0] >= base[1] ? 0 : 1;
    const shutout = handsWon[1 - winner] === 0;
    boxBonus[0] = handsWon[0] * rules.boxBonus;
    boxBonus[1] = handsWon[1] * rules.boxBonus;
    gameBonus[winner] = shutout && rules.shutoutDoubles ? rules.gameBonus * 2 : rules.gameBonus;
  }
  const final = base.map((b, i) => b + boxBonus[i] + gameBonus[i]);
  return { base, handsWon, boxBonus, gameBonus, final, reachedTarget };
}

// ---------- Partnerships ----------

/** Partners sit across from each other: seats 1 and 3 against seats 2 and 4. */
export const PARTNERSHIPS = [
  [0, 2],
  [1, 3],
];

export const isTeamKind = (kind: GameState['kind']) => kind === 'spades' || kind === 'euchre';

/** Which team (0 or 1) a seat plays for in a partnership game. */
export const teamOfSeat = (seat: number) => seat % 2;

// ---------- Spades ----------

export const SPADES_TRICKS = 13;

/** The hand being played (1-based) and whether it is waiting on bids or tricks. */
export function spadesProgress(state: SpadesState): { hand: number; phase: 'bid' | 'tricks' } {
  const last = state.rounds[state.rounds.length - 1];
  if (last && last.tricks === null) return { hand: state.rounds.length, phase: 'tricks' };
  return { hand: state.rounds.length + 1, phase: 'bid' };
}

export type SpadesTeamHand = {
  /** Combined bid of the partners who did not bid nil. */
  bid: number;
  /** Tricks that count toward that bid. A failed nil bidder's tricks do not. */
  tricks: number;
  /** Points for the hand, before any bag penalty. */
  points: number;
  /** Overtricks collected this hand. */
  bags: number;
  made: boolean;
  /** One entry per nil bid on the team. */
  nils: { seat: number; blind: boolean; made: boolean }[];
};

/** One team's result for one hand. `tricks` must be filled in. */
export function spadesTeamHand(round: SpadesRound, team: number, rules: SpadesRules = STANDARD_RULES.spades): SpadesTeamHand {
  const tricks = round.tricks ?? [];
  let bid = 0;
  let counted = 0;
  let points = 0;
  let bags = 0;
  const nils: SpadesTeamHand['nils'] = [];

  for (const seat of PARTNERSHIPS[team]) {
    const took = tricks[seat] ?? 0;
    if (round.bids[seat] > 0) {
      bid += round.bids[seat];
      counted += took;
      continue;
    }
    const blind = !!round.blind[seat];
    const bonus = blind ? rules.blindNilBonus : rules.nilBonus;
    const made = took === 0;
    points += made ? bonus : -bonus;
    // Tricks taken on a failed nil don't help the partner's bid, but still count as bags.
    if (!made) {
      bags += took;
      points += took;
    }
    nils.push({ seat, blind, made });
  }

  const made = bid > 0 && counted >= bid;
  if (bid > 0) {
    if (made) {
      points += 10 * bid + (counted - bid);
      bags += counted - bid;
    } else {
      points -= 10 * bid;
    }
  }
  return { bid, tricks: counted, points, bags, made, nils };
}

export type SpadesScore = {
  /** Running totals for the two teams, bag penalties included. */
  totals: number[];
  /** Bags each team is currently carrying toward the next penalty. */
  bags: number[];
  /** Per scored hand: each team's result and how many bag penalties landed (a low limit can be passed twice at once). */
  hands: { teams: SpadesTeamHand[]; penalties: number[] }[];
};

export function spadesScore(state: SpadesState): SpadesScore {
  const rules = state.rules ?? STANDARD_RULES.spades;
  const totals = [0, 0];
  const bags = [0, 0];
  const hands: SpadesScore['hands'] = [];
  for (const round of state.rounds) {
    if (!round.tricks) continue;
    const teams = [0, 1].map((team) => spadesTeamHand(round, team, rules));
    const penalties = [0, 0];
    teams.forEach((t, team) => {
      totals[team] += t.points;
      bags[team] += t.bags;
      while (rules.bagLimit > 0 && bags[team] >= rules.bagLimit) {
        bags[team] -= rules.bagLimit;
        totals[team] -= rules.bagPenalty;
        penalties[team] += 1;
      }
    });
    hands.push({ teams, penalties });
  }
  return { totals, bags, hands };
}

// ---------- Euchre ----------

export const EUCHRE_TRICKS = 5;

export type EuchreResult = { team: number; points: number; label: string };

export function euchreHandResult(hand: EuchreHand, rules: EuchreRules = STANDARD_RULES.euchre): EuchreResult {
  if (hand.tricks < 3) return { team: 1 - hand.makers, points: rules.euchrePoints, label: 'Euchred' };
  if (hand.tricks < EUCHRE_TRICKS) return { team: hand.makers, points: 1, label: hand.alone ? 'Alone, made it' : 'Made it' };
  return hand.alone
    ? { team: hand.makers, points: rules.lonerPoints, label: 'Loner march' }
    : { team: hand.makers, points: rules.marchPoints, label: 'March' };
}

export function euchreTotals(state: EuchreState): number[] {
  const rules = state.rules ?? STANDARD_RULES.euchre;
  const totals = [0, 0];
  for (const hand of state.hands) {
    const r = euchreHandResult(hand, rules);
    totals[r.team] += r.points;
  }
  return totals;
}

// ---------- Custom templates ----------

export function customTotals(state: CustomState, players: number): number[] {
  const totals = zeros(players);
  for (const r of state.rounds) r.forEach((p, i) => (totals[i] += p));
  return totals;
}

// ---------- Shared ----------

export type Summary = {
  /** One total per seat. In partnership games both partners carry their team's total. */
  totals: number[];
  /** Seats grouped by who scores together: one seat each, or two partnerships. */
  sides: number[][];
  highWins: boolean;
  /** The game reached its own end condition. */
  natural: boolean;
  /** The game is over, either naturally or because the user ended it. */
  finished: boolean;
  /** Players currently in the lead (may be a tie). */
  leaders: number[];
  /** Winners once finished, otherwise empty. */
  winners: number[];
  /** Short progress text, e.g. "Round 3 of 12". */
  status: string;
};

export function summarize(session: Session): Summary {
  const n = session.players.length;
  const s = session.state;
  let totals: number[];
  let natural = false;
  let highWins = true;
  let status = '';

  switch (s.kind) {
    case 'wizard': {
      const total = wizardTotalRounds(n);
      const done = s.rounds.filter((r) => r.tricks).length;
      totals = wizardTotals(s, n);
      natural = done >= total;
      status = natural ? `${total} rounds played` : `Round ${done + 1} of ${total}`;
      break;
    }
    case 'hearts': {
      totals = heartsTotals(s, n);
      highWins = false;
      natural = totals.some((t) => t >= s.target);
      status = `${plural(s.rounds.length, 'round')} · to ${s.target}`;
      break;
    }
    case 'cribbage': {
      totals = cribbageTotals(s, n);
      natural = totals.some((t) => t >= s.target);
      status = `First to ${s.target}`;
      break;
    }
    case 'gin': {
      const b = ginBreakdown(s);
      totals = b.final;
      natural = b.reachedTarget;
      status = `${plural(s.hands.length, 'hand')} · to ${s.target}`;
      break;
    }
    case 'spades': {
      const team = spadesScore(s).totals;
      totals = zeros(n).map((_, seat) => team[teamOfSeat(seat)]);
      natural = team.some((t) => t >= s.target);
      status = `${plural(s.rounds.filter((r) => r.tricks).length, 'hand')} \u00b7 to ${s.target}`;
      break;
    }
    case 'euchre': {
      const team = euchreTotals(s);
      totals = zeros(n).map((_, seat) => team[teamOfSeat(seat)]);
      natural = team.some((t) => t >= s.target);
      status = `${plural(s.hands.length, 'hand')} \u00b7 to ${s.target}`;
      break;
    }
    case 'custom': {
      totals = customTotals(s, n);
      highWins = s.rules.highWins;
      const end = s.rules.end;
      if (end.type === 'target') {
        natural = totals.some((t) => t >= end.value);
        status = `${plural(s.rounds.length, 'round')} · to ${end.value}`;
      } else if (end.type === 'rounds') {
        natural = s.rounds.length >= end.value;
        status = natural
          ? `${end.value} rounds played`
          : `Round ${s.rounds.length + 1} of ${end.value}`;
      } else {
        status = plural(s.rounds.length, 'round');
      }
      break;
    }
  }

  const finished = natural || session.endedManually;
  const lead = leaders(totals, highWins);
  const sides = isTeamKind(s.kind) ? PARTNERSHIPS : totals.map((_, seat) => [seat]);
  return { totals, sides, highWins, natural, finished, leaders: lead, winners: finished ? lead : [], status };
}

/** Rounds, hands or deals finished so far: how many times the deal has moved on. */
export function dealsCompleted(state: GameState): number {
  switch (state.kind) {
    case 'wizard':
      return state.rounds.filter((r) => r.tricks).length;
    case 'hearts':
    case 'custom':
      return state.rounds.length;
    case 'gin':
    case 'euchre':
      return state.hands.length;
    case 'spades':
      return state.rounds.filter((r) => r.tricks).length;
    case 'cribbage':
      return state.dealer;
  }
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Seat index of whoever deals now, or null when this game does not track a dealer. */
export function currentDealer(session: Session): number | null {
  if (!session.dealer) return null;
  const n = session.players.length;
  return mod(session.dealer.first + session.dealer.adjust + dealsCompleted(session.state), n);
}

/** The `adjust` value that makes `seat` the dealer right now. Rotation carries on from there. */
export function dealerAdjustFor(session: Session, seat: number): number {
  const first = session.dealer?.first ?? 0;
  return mod(seat - first - dealsCompleted(session.state), session.players.length);
}

export type Standing = { seats: number[]; label: string; total: number; leading: boolean; won: boolean };

/** One line per side (a player, or a partnership) for scoreboards and game lists. */
export function standings(summary: Summary, names: string[]): Standing[] {
  return summary.sides.map((seats) => ({
    seats,
    label: seats.map((seat) => names[seat]).join(' & '),
    total: summary.totals[seats[0]],
    leading: summary.leaders.includes(seats[0]),
    won: summary.winners.includes(seats[0]),
  }));
}

/** "Ana wins", "Ana & Dev win", or "Ana and Ben tie" for a finished game. */
export function winnerLine(summary: Summary, names: string[]): string {
  const won = standings(summary, names).filter((s) => s.won);
  if (won.length > 1) return `${won.map((s) => s.label).join(' and ')} tie`;
  return won.length ? `${won[0].label} ${won[0].seats.length > 1 ? 'win' : 'wins'}` : '';
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function canUndo(state: GameState): boolean {
  switch (state.kind) {
    case 'wizard':
    case 'hearts':
    case 'spades':
    case 'custom':
      return state.rounds.length > 0;
    case 'cribbage':
      return state.pegs.length > 0;
    case 'gin':
    case 'euchre':
      return state.hands.length > 0;
  }
}

/** Step back one entry. For Wizard this reopens tricks first, then bids. */
export function undoLast(state: GameState): GameState {
  switch (state.kind) {
    case 'wizard': {
      const last = state.rounds[state.rounds.length - 1];
      if (!last) return state;
      const rest = state.rounds.slice(0, -1);
      return last.tricks ? { ...state, rounds: [...rest, { ...last, tricks: null }] } : { ...state, rounds: rest };
    }
    case 'hearts':
      return {
        ...state,
        rounds: state.rounds.slice(0, -1),
        jacks: state.jacks?.slice(0, state.rounds.length - 1),
      };
    case 'custom':
      return { ...state, rounds: state.rounds.slice(0, -1) };
    case 'cribbage':
      return { ...state, pegs: state.pegs.slice(0, -1) };
    case 'gin':
      return { ...state, hands: state.hands.slice(0, -1) };
    case 'euchre':
      return { ...state, hands: state.hands.slice(0, -1) };
    case 'spades': {
      const last = state.rounds[state.rounds.length - 1];
      if (!last) return state;
      const rest = state.rounds.slice(0, -1);
      return last.tricks ? { ...state, rounds: [...rest, { ...last, tricks: null }] } : { ...state, rounds: rest };
    }
  }
}
