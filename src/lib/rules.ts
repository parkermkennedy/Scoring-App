import type { BuiltInKind, GameDef, HouseRules } from './types';

/** The rules each built-in game uses until the user changes them. */
export const STANDARD_RULES: HouseRules = {
  wizard: { exactBase: 20, perTrick: 10, missPerTrick: 10, noEvenBids: false },
  hearts: { target: 100, moon: 'add', jackOfDiamonds: false, resetOnExact: false },
  cribbage: { target: 121 },
  gin: {
    target: 100,
    knockLimit: 10,
    ginBonus: 25,
    bigGinBonus: 31,
    allowBigGin: true,
    undercutBonus: 25,
    boxBonus: 25,
    gameBonus: 100,
    shutoutDoubles: true,
  },
  spades: { target: 500, nilBonus: 100, allowBlindNil: true, blindNilBonus: 200, bagLimit: 10, bagPenalty: 100 },
  euchre: { target: 10, marchPoints: 2, lonerPoints: 4, euchrePoints: 2 },
};

/** Saved house rules laid over the standard ones, so rules added in later versions get their defaults. */
export function resolveRules(saved: Partial<HouseRules> | undefined): HouseRules {
  return {
    wizard: { ...STANDARD_RULES.wizard, ...saved?.wizard },
    hearts: { ...STANDARD_RULES.hearts, ...saved?.hearts },
    cribbage: { ...STANDARD_RULES.cribbage, ...saved?.cribbage },
    gin: { ...STANDARD_RULES.gin, ...saved?.gin },
    spades: { ...STANDARD_RULES.spades, ...saved?.spades },
    euchre: { ...STANDARD_RULES.euchre, ...saved?.euchre },
  };
}

export const isBuiltInKind = (kind: GameDef['kind']): kind is BuiltInKind => kind !== 'custom';

/** True when the user has changed anything from the standard rules for this game. */
export function hasHouseRules(kind: BuiltInKind, rules: HouseRules): boolean {
  return JSON.stringify(rules[kind]) !== JSON.stringify(STANDARD_RULES[kind]);
}

/** Plain-language summary of how a built-in game is scored under the given rules. */
export function describeRules(kind: BuiltInKind, rules: HouseRules): string[] {
  switch (kind) {
    case 'wizard': {
      const r = rules.wizard;
      return [
        'Round 1 deals one card each, round 2 two cards, and so on until the 60-card deck runs out.',
        'The deal passes to the next player each round.',
        r.noEvenBids
          ? 'Everyone bids, and the bids may not add up to the number of tricks. Then enter the tricks each player took.'
          : 'Everyone bids, then enters the tricks they took. Tricks must add up to the cards dealt.',
        `A correct bid scores ${r.exactBase} plus ${r.perTrick} per trick. A wrong bid loses ${r.missPerTrick} per trick over or under.`,
        'Highest score after the last round wins.',
      ];
    }
    case 'hearts': {
      const r = rules.hearts;
      return [
        'Each heart is 1 point and the queen of spades is 13, so every round adds up to 26.',
        r.moon === 'add'
          ? 'Shooting the moon (taking all 26) gives you 0 and everyone else 26.'
          : 'Shooting the moon (taking all 26) takes 26 off your own score.',
        ...(r.jackOfDiamonds ? ['Taking the jack of diamonds takes 10 off your score.'] : []),
        ...(r.resetOnExact ? [`Landing exactly on ${r.target} drops you back to ${Math.floor(r.target / 2)}.`] : []),
        `The game ends when someone reaches ${r.target}. Lowest score wins.`,
      ];
    }
    case 'cribbage':
      return [
        'Tap to peg points as they are scored during play, the show and the crib.',
        `First to ${rules.cribbage.target} wins the moment they peg out.`,
        'A loser short of three quarters of the way is skunked; short of half way is double skunked.',
        'Each player is scored individually.',
      ];
    case 'gin': {
      const r = rules.gin;
      return [
        `Knock with ${r.knockLimit} or less deadwood: the knocker scores the difference in deadwood.`,
        `Undercut: if the opponent has the same or less deadwood, they score the difference plus ${r.undercutBonus}.`,
        r.allowBigGin
          ? `Gin scores ${r.ginBonus} plus the opponent’s deadwood. Big gin scores ${r.bigGinBonus} plus deadwood.`
          : `Gin scores ${r.ginBonus} plus the opponent’s deadwood.`,
        `When someone reaches ${r.target}, each player adds ${r.boxBonus} per hand won and the winner adds a ${r.gameBonus} game bonus${
          r.shutoutDoubles ? ` (${r.gameBonus * 2} for a shutout)` : ''
        }.`,
      ];
    }
    case 'spades': {
      const r = rules.spades;
      return [
        'Four players in two partnerships; partners sit across from each other.',
        'Partners\u2019 bids are added together. Making the bid scores 10 per trick bid, plus 1 for each extra trick (a bag).',
        'Missing the bid loses 10 per trick bid.',
        r.bagLimit > 0
          ? `Every ${r.bagLimit} bags costs ${r.bagPenalty} points.`
          : 'Bags carry no penalty.',
        `A nil bid (zero tricks) wins or loses ${r.nilBonus}${r.allowBlindNil ? `; a blind nil wins or loses ${r.blindNilBonus}` : ''}. Tricks taken on a failed nil count as bags, not toward the partner\u2019s bid.`,
        `First team to ${r.target} wins.`,
      ];
    }
    case 'euchre': {
      const r = rules.euchre;
      return [
        'Four players in two partnerships; partners sit across from each other.',
        'The team that calls trump scores 1 point for taking three or four of the five tricks.',
        `Taking all five (a march) scores ${r.marchPoints}, or ${r.lonerPoints} when going alone.`,
        `If the callers take fewer than three tricks they are euchred and the other team scores ${r.euchrePoints}.`,
        `First team to ${r.target} wins.`,
      ];
    }
  }
}
