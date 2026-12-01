import type { GameDef } from './types';

export const BUILT_IN_GAMES: GameDef[] = [
  {
    id: 'wizard',
    name: 'Wizard',
    kind: 'wizard',
    builtIn: true,
    minPlayers: 3,
    maxPlayers: 6,
    blurb: 'Bid the exact number of tricks you will take.',
  },
  {
    id: 'hearts',
    name: 'Hearts',
    kind: 'hearts',
    builtIn: true,
    minPlayers: 3,
    maxPlayers: 6,
    blurb: 'Avoid hearts and the queen of spades.',
  },
  {
    id: 'cribbage',
    name: 'Cribbage',
    kind: 'cribbage',
    builtIn: true,
    minPlayers: 2,
    maxPlayers: 4,
    blurb: 'Peg your way around the board.',
  },
  {
    id: 'gin',
    name: 'Gin Rummy',
    kind: 'gin',
    builtIn: true,
    minPlayers: 2,
    maxPlayers: 2,
    blurb: 'Knock, gin or undercut your opponent.',
  },
  {
    id: 'spades',
    name: 'Spades',
    kind: 'spades',
    builtIn: true,
    minPlayers: 4,
    maxPlayers: 4,
    blurb: 'Bid with your partner, and watch the bags.',
  },
  {
    id: 'euchre',
    name: 'Euchre',
    kind: 'euchre',
    builtIn: true,
    minPlayers: 4,
    maxPlayers: 4,
    blurb: 'Call trump, march, or get euchred.',
  },
  {
    id: 'five-crowns',
    name: 'Five Crowns',
    kind: 'custom',
    builtIn: true,
    minPlayers: 2,
    maxPlayers: 7,
    blurb: 'Eleven rounds, a new wild card each time.',
    look: { glyph: '\u2605', color: '#E0A526' },
    notes: [
      'Round 1 deals 3 cards with 3s wild; each round adds a card and moves the wild up, ending with 13 cards and kings wild.',
      'When someone goes out, everyone else counts the cards left in their hand: number cards at face value, jack 11, queen 12, king 13, the round\u2019s wild card 20, joker 50.',
    ],
    custom: {
      highWins: false,
      end: { type: 'rounds', value: 11 },
      quickAdds: [20, 50],
      trackDealer: true,
      roundLabels: ['3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'].map(
        (wild, i) => `${i + 3} cards \u00b7 ${wild}s wild`,
      ),
    },
  },
  {
    id: 'flip-7',
    name: 'Flip 7',
    kind: 'custom',
    builtIn: true,
    minPlayers: 2,
    maxPlayers: 12,
    blurb: 'Push your luck, but don\u2019t flip a pair.',
    look: { glyph: '7', color: '#E0663A' },
    notes: [
      'Each round, add up your number cards, double them if you hold the \u00d72 card, then add any bonus cards.',
      'Flipping seven different number cards adds 15. Bust on a repeated number and you score 0 for the round.',
    ],
    custom: { highWins: true, end: { type: 'target', value: 200 }, quickAdds: [15, 10, 5], trackDealer: true },
  },
  {
    id: 'triominoes',
    name: 'Triominoes',
    kind: 'custom',
    builtIn: true,
    minPlayers: 2,
    maxPlayers: 6,
    blurb: 'Match the corners, count the points.',
    look: { glyph: '\u25B2', color: '#5B8DD9' },
    notes: [
      'A played tile scores the sum of its three numbers. Add 40 for completing a bridge and 50 for a hexagon.',
      'Drawing a tile costs 5; drawing three and still not playing costs 10 more.',
      'Going out earns 25 plus the points left in everyone else\u2019s hand.',
      'Save a row of scores as often as you like: after every turn, or once a round.',
    ],
    custom: { highWins: true, end: { type: 'target', value: 400 }, quickAdds: [25, 40, 50, -5, -10], trackDealer: false },
  },
  {
    id: 'mexican-train',
    name: 'Mexican Train',
    kind: 'custom',
    builtIn: true,
    minPlayers: 2,
    maxPlayers: 8,
    blurb: 'Thirteen rounds of dominoes, lowest pips wins.',
    look: { glyph: '\u25A0', color: '#C8553D' },
    notes: [
      'Each round starts from the next double down, from the double 12 to the double blank.',
      'When someone plays their last domino, everyone else counts the pips left in their hand.',
    ],
    custom: {
      highWins: false,
      end: { type: 'rounds', value: 13 },
      quickAdds: [],
      trackDealer: false,
      roundLabels: Array.from({ length: 13 }, (_, i) => (i === 12 ? 'Starts on the double blank' : `Starts on the double ${12 - i}`)),
    },
  },
];

export function describeCustom(def: GameDef): string[] {
  const c = def.custom;
  if (!c) return [];
  const lines = [...(def.notes ?? []), c.highWins ? 'Highest score wins.' : 'Lowest score wins.'];
  if (c.trackDealer !== false) lines.push('The deal passes to the next player each round.');
  if (c.end.type === 'target') lines.push(`The game ends when someone reaches ${c.end.value}.`);
  else if (c.end.type === 'rounds') lines.push(`The game ends after ${c.end.value} rounds.`);
  else lines.push('The game runs until you end it.');
  return lines;
}

export const tracksDealer = (def: GameDef) => def.kind !== 'custom' || def.custom?.trackDealer !== false;

/** Suit-style mark and colour that give each game its own identity in the catalog. */
export const GAME_STYLE: Record<GameDef['kind'], { glyph: string; color: string }> = {
  wizard: { glyph: '\u2726', color: '#8B7BD8' },
  hearts: { glyph: '\u2665', color: '#D9534F' },
  cribbage: { glyph: '\u25CF', color: '#3FA37C' },
  gin: { glyph: '\u2666', color: '#D99A2B' },
  spades: { glyph: '\u2660', color: '#7C8CA0' },
  euchre: { glyph: '\u2663', color: '#2F9E9E' },
  custom: { glyph: '\u25C6', color: '#5B8DD9' },
};

/**
 * Put games in the user's chosen order. Anything not in that order yet, such as a
 * newly added template, keeps its natural place after everything that has been ordered.
 */
export function orderGames(games: GameDef[], order: string[] | undefined): GameDef[] {
  if (!order?.length) return games;
  const rank = new Map(order.map((id, i) => [id, i]));
  return games
    .map((game, natural) => ({ game, position: rank.get(game.id) ?? order.length + natural }))
    .sort((a, b) => a.position - b.position)
    .map((entry) => entry.game);
}

/** The mark and colour a game shows in the catalog. */
export const gameLook = (game: GameDef | undefined) => game?.look ?? GAME_STYLE[game?.kind ?? 'custom'];

/** A preloaded game that is scored round by round with the template engine. */
export const isPreset = (game: GameDef) => game.builtIn && game.kind === 'custom';

export function playerRange(def: GameDef): string {
  return def.minPlayers === def.maxPlayers
    ? `${def.minPlayers} players`
    : `${def.minPlayers}–${def.maxPlayers} players`;
}
