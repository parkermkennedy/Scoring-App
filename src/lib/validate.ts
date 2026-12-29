import { STANDARD_RULES, isBuiltInKind } from './rules';
import type { BuiltInKind, Data, GameKind } from './types';

/*
 * Checks that stored or restored data has the shape the app relies on, so that a damaged file
 * is refused up front instead of crashing a screen later. Fields that older versions of the
 * app did not write (dealer, colour, rules, jacks) may be missing, but not the wrong type.
 */

type Check = (value: unknown) => boolean;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isString: Check = (v) => typeof v === 'string';
const isBoolean: Check = (v) => typeof v === 'boolean';
const isNumber: Check = (v) => typeof v === 'number' && Number.isFinite(v);
const optional = (check: Check): Check => (v) => v === undefined || check(v);
const nullable = (check: Check): Check => (v) => v === null || check(v);
const listOf = (check: Check, length?: number): Check => (v) =>
  Array.isArray(v) && (length === undefined || v.length === length) && v.every(check);
const shape = (fields: Record<string, Check>): Check => (v) =>
  isRecord(v) && Object.entries(fields).every(([key, check]) => check(v[key]));
const seatOf = (players: number): Check => (v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < players;

/** Saved rules may leave some out, but the ones present must match the type of the standard rule. */
const rulesFor = (kind: BuiltInKind): Check => (v) =>
  isRecord(v) &&
  Object.entries(STANDARD_RULES[kind]).every(([key, standard]) =>
    optional(typeof standard === 'number' ? isNumber : (x) => typeof x === typeof standard)(v[key]),
  );

const isEnd: Check = (v) => isRecord(v) && (v.type === 'open' || ((v.type === 'target' || v.type === 'rounds') && isNumber(v.value)));

const isCustomRules = shape({
  highWins: isBoolean,
  end: isEnd,
  quickAdds: listOf(isNumber),
  trackDealer: optional(isBoolean),
  roundLabels: optional(listOf(isString)),
});

const isPlayer = shape({ id: isString, name: isString, color: optional(isNumber) });

const isTemplate = shape({
  id: isString,
  name: isString,
  kind: (v) => v === 'custom',
  minPlayers: isNumber,
  maxPlayers: isNumber,
  custom: optional(isCustomRules),
});

/** The checks for each kind of game, given how many players are seated. */
const STATE_CHECKS: Record<GameKind, (players: number) => Check> = {
  wizard: (n) =>
    shape({
      rounds: listOf(shape({ bids: listOf(isNumber, n), tricks: nullable(listOf(isNumber, n)) })),
      rules: optional(rulesFor('wizard')),
    }),
  hearts: (n) =>
    shape({
      target: isNumber,
      rounds: listOf(listOf(isNumber, n)),
      jacks: optional(listOf(nullable(seatOf(n)))),
      rules: optional(rulesFor('hearts')),
    }),
  cribbage: (n) => shape({ target: isNumber, dealer: isNumber, pegs: listOf(shape({ player: seatOf(n), points: isNumber })) }),
  gin: (n) =>
    n === 2
      ? shape({
          target: isNumber,
          hands: listOf(
            shape({
              knocker: seatOf(2),
              type: (v) => v === 'knock' || v === 'gin' || v === 'bigGin',
              knockerDeadwood: isNumber,
              opponentDeadwood: isNumber,
            }),
          ),
          rules: optional(rulesFor('gin')),
        })
      : () => false,
  spades: (n) =>
    n === 4
      ? shape({
          target: isNumber,
          rounds: listOf(shape({ bids: listOf(isNumber, 4), blind: listOf(isBoolean, 4), tricks: nullable(listOf(isNumber, 4)) })),
          rules: optional(rulesFor('spades')),
        })
      : () => false,
  euchre: (n) =>
    n === 4
      ? shape({
          target: isNumber,
          hands: listOf(shape({ makers: seatOf(2), alone: isBoolean, tricks: isNumber })),
          rules: optional(rulesFor('euchre')),
        })
      : () => false,
  custom: (n) => shape({ rules: isCustomRules, rounds: listOf(listOf(isNumber, n)) }),
};

const isSessionBase = shape({
  id: isString,
  gameId: isString,
  players: listOf(isPlayer),
  createdAt: isNumber,
  updatedAt: isNumber,
  finishedAt: optional(nullable(isNumber)),
  endedManually: optional(isBoolean),
  dealer: optional(nullable(shape({ first: isNumber, adjust: isNumber }))),
});

const isSession: Check = (v) => {
  if (!isRecord(v) || !isSessionBase(v) || !isRecord(v.state)) return false;
  const players = (v.players as unknown[]).length;
  const kind = v.state.kind;
  if (players === 0 || typeof kind !== 'string' || !Object.hasOwn(STATE_CHECKS, kind)) return false;
  return STATE_CHECKS[kind as GameKind](players)(v.state);
};

const isHouseRules: Check = (v) =>
  isRecord(v) && (Object.keys(STANDARD_RULES) as GameKind[]).every((kind) => !isBuiltInKind(kind) || optional(rulesFor(kind))(v[kind]));

const isData = shape({
  players: listOf(isPlayer),
  templates: listOf(isTemplate),
  sessions: listOf(isSession),
  houseRules: optional(isHouseRules),
  presetRules: optional((v) => isRecord(v) && Object.values(v).every(isCustomRules)),
  gameOrder: optional(listOf(isString)),
  settings: optional(isRecord),
});

/** True when every player, template, game and rule can safely be shown and scored. */
export const isValidData = (value: unknown): value is Data => isData(value);
