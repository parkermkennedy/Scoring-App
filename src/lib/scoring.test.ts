import assert from 'node:assert/strict';
import { test } from 'node:test';

import { STANDARD_RULES, describeRules, hasHouseRules, resolveRules } from './rules';
import { playerStats } from './stats';
import {
  currentDealer,
  dealerAdjustFor,
  cribbageSkunk,
  cribbageTotals,
  ginBreakdown,
  ginHandResult,
  heartsRoundScores,
  euchreHandResult,
  heartsRoundValid,
  heartsTotals,
  spadesScore,
  spadesTeamHand,
  standings,
  winnerLine,
  leaders,
  summarize,
  undoLast,
  wizardProgress,
  wizardRoundScore,
  wizardTotalRounds,
} from './scoring';
import type { GameState, Session, SpadesState } from './types';

const session = (players: number, state: GameState, endedManually = false): Session => ({
  id: 's',
  gameId: 'g',
  players: Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `P${i}` })),
  createdAt: 0,
  updatedAt: 0,
  finishedAt: null,
  endedManually,
  dealer: { first: 0, adjust: 0 },
  state,
});

test('wizard: round count depends on players', () => {
  assert.deepEqual([3, 4, 5, 6].map(wizardTotalRounds), [20, 15, 12, 10]);
});

test('wizard: exact bids score 20 + 10 per trick, misses lose 10 per trick off', () => {
  assert.equal(wizardRoundScore(0, 0), 20);
  assert.equal(wizardRoundScore(3, 3), 50);
  assert.equal(wizardRoundScore(2, 0), -20);
  assert.equal(wizardRoundScore(1, 4), -30);
});

test('wizard: progress, totals, undo and finish', () => {
  let state: GameState = { kind: 'wizard', rounds: [{ bids: [1, 0, 0], tricks: null }] };
  assert.deepEqual(wizardProgress(state), { round: 1, phase: 'tricks' });
  state = { kind: 'wizard', rounds: [{ bids: [1, 0, 0], tricks: [0, 1, 0] }] };
  assert.deepEqual(wizardProgress(state), { round: 2, phase: 'bid' });
  const s = summarize(session(3, state));
  assert.deepEqual(s.totals, [-10, -10, 20]);
  assert.equal(s.status, 'Round 2 of 20');
  assert.equal(s.finished, false);

  const reopened = undoLast(state);
  assert.deepEqual(reopened, { kind: 'wizard', rounds: [{ bids: [1, 0, 0], tricks: null }] });
  assert.deepEqual(undoLast(reopened), { kind: 'wizard', rounds: [] });

  const full: GameState = {
    kind: 'wizard',
    rounds: Array.from({ length: 10 }, () => ({ bids: [0, 0, 0, 0, 0, 0], tricks: [0, 0, 0, 0, 0, 0] })),
  };
  const done = summarize(session(6, full));
  assert.equal(done.finished, true);
  assert.equal(done.winners.length, 6);
});

test('hearts: rounds must total 26 and the moon flips the scores', () => {
  assert.equal(heartsRoundValid([13, 5, 8, 0]), true);
  assert.equal(heartsRoundValid([13, 5, 7, 0]), false);
  assert.deepEqual(heartsRoundScores([13, 5, 8, 0]), [13, 5, 8, 0]);
  assert.deepEqual(heartsRoundScores([0, 26, 0, 0]), [26, 0, 26, 26]);
});

test('hearts: lowest score wins once someone hits the target', () => {
  const state: GameState = { kind: 'hearts', target: 50, rounds: [[26, 0, 0, 0], [20, 6, 0, 0]] };
  const s = summarize(session(4, state));
  assert.deepEqual(s.totals, [20, 32, 26, 26]);
  assert.equal(s.finished, false);
  const over = summarize(session(4, { ...state, rounds: [...state.rounds, [0, 20, 3, 3]] }));
  assert.deepEqual(over.totals, [20, 52, 29, 29]);
  assert.equal(over.finished, true);
  assert.deepEqual(over.winners, [0]);
});

test('cribbage: pegging caps at the target and ends the game', () => {
  const state: GameState = {
    kind: 'cribbage',
    target: 121,
    dealer: 0,
    pegs: [{ player: 0, points: 118 }, { player: 1, points: 60 }, { player: 0, points: 12 }],
  };
  assert.deepEqual(cribbageTotals(state, 2), [121, 60]);
  const s = summarize(session(2, state));
  assert.equal(s.finished, true);
  assert.deepEqual(s.winners, [0]);
  assert.equal(cribbageSkunk(60, 121), 'double');
  assert.equal(cribbageSkunk(61, 121), 'skunk');
  assert.equal(cribbageSkunk(90, 121), 'skunk');
  assert.equal(cribbageSkunk(91, 121), null);
});

test('gin: knock, undercut, gin and big gin', () => {
  assert.deepEqual(
    ginHandResult({ knocker: 0, type: 'knock', knockerDeadwood: 4, opponentDeadwood: 30 }),
    { winner: 0, points: 26, label: 'Knock', undercut: false },
  );
  assert.deepEqual(
    ginHandResult({ knocker: 0, type: 'knock', knockerDeadwood: 8, opponentDeadwood: 8 }),
    { winner: 1, points: 25, label: 'Undercut', undercut: true },
  );
  assert.deepEqual(
    ginHandResult({ knocker: 1, type: 'knock', knockerDeadwood: 9, opponentDeadwood: 3 }),
    { winner: 0, points: 31, label: 'Undercut', undercut: true },
  );
  assert.equal(ginHandResult({ knocker: 1, type: 'gin', knockerDeadwood: 0, opponentDeadwood: 17 }).points, 42);
  assert.equal(ginHandResult({ knocker: 1, type: 'bigGin', knockerDeadwood: 0, opponentDeadwood: 17 }).points, 48);
});

test('gin: bonuses apply only once the target is reached', () => {
  const hand = { knocker: 0, type: 'gin', knockerDeadwood: 0, opponentDeadwood: 25 } as const;
  const early = ginBreakdown({ kind: 'gin', target: 100, hands: [hand] });
  assert.deepEqual(early.final, [50, 0]);
  assert.equal(early.reachedTarget, false);

  const shutout = ginBreakdown({ kind: 'gin', target: 100, hands: [hand, hand] });
  assert.deepEqual(shutout.base, [100, 0]);
  assert.deepEqual(shutout.final, [100 + 50 + 200, 0]);

  const contested = ginBreakdown({
    kind: 'gin',
    target: 100,
    hands: [hand, { knocker: 1, type: 'knock', knockerDeadwood: 2, opponentDeadwood: 12 }, hand],
  });
  assert.deepEqual(contested.base, [100, 10]);
  assert.deepEqual(contested.final, [100 + 50 + 100, 10 + 25]);
});

test('custom: target, fixed rounds, open-ended and low-wins', () => {
  const rounds = [[10, 4], [7, 9]];
  const target = summarize(
    session(2, { kind: 'custom', rules: { highWins: true, end: { type: 'target', value: 15 }, quickAdds: [] }, rounds }),
  );
  assert.deepEqual(target.totals, [17, 13]);
  assert.deepEqual(target.winners, [0]);

  const fixed = summarize(
    session(2, { kind: 'custom', rules: { highWins: false, end: { type: 'rounds', value: 3 }, quickAdds: [] }, rounds }),
  );
  assert.equal(fixed.finished, false);
  assert.equal(fixed.status, 'Round 3 of 3');
  assert.deepEqual(fixed.leaders, [1]);

  const open: GameState = { kind: 'custom', rules: { highWins: false, end: { type: 'open' }, quickAdds: [] }, rounds };
  assert.equal(summarize(session(2, open)).finished, false);
  const ended = summarize(session(2, open, true));
  assert.equal(ended.finished, true);
  assert.deepEqual(ended.winners, [1]);
});

test('leaders handles ties', () => {
  assert.deepEqual(leaders([5, 9, 9], true), [1, 2]);
  assert.deepEqual(leaders([5, 9, 5], false), [0, 2]);
});

test('dealer: rotates each round, follows a manual mark, and steps back on undo', () => {
  const start = session(3, { kind: 'hearts', target: 100, rounds: [] });
  start.dealer = { first: 1, adjust: 0 };
  assert.equal(currentDealer(start), 1);

  const afterTwo = { ...start, state: { kind: 'hearts', target: 100, rounds: [[26, 0, 0], [0, 13, 13]] } as GameState };
  assert.equal(currentDealer(afterTwo), 0);

  // Mark seat 2 as dealer now; the next round moves on to seat 0.
  const marked = { ...afterTwo, dealer: { first: 1, adjust: dealerAdjustFor(afterTwo, 2) } };
  assert.equal(currentDealer(marked), 2);
  const next = { ...marked, state: { kind: 'hearts', target: 100, rounds: [[26, 0, 0], [0, 13, 13], [1, 12, 13]] } as GameState };
  assert.equal(currentDealer(next), 0);
  assert.equal(currentDealer({ ...next, state: undoLast(next.state) }), 2);

  assert.equal(currentDealer({ ...start, dealer: null }), null);
});

test('dealer: wizard waits for tricks, cribbage moves only on next deal', () => {
  const bidding = session(3, { kind: 'wizard', rounds: [{ bids: [0, 0, 0], tricks: null }] });
  assert.equal(currentDealer(bidding), 0);
  const scored = session(3, { kind: 'wizard', rounds: [{ bids: [0, 0, 0], tricks: [1, 0, 0] }] });
  assert.equal(currentDealer(scored), 1);
  const crib = session(2, { kind: 'cribbage', target: 121, dealer: 3, pegs: [{ player: 0, points: 4 }] });
  assert.equal(currentDealer(crib), 1);
});

test('stats: only naturally finished games count', () => {
  const gin = (id: string, winnerSeat: number, at: number, ended = false, done = true): Session => ({
    ...session(2, {
      kind: 'gin',
      target: 100,
      hands: done ? [{ knocker: winnerSeat, type: 'gin', knockerDeadwood: 0, opponentDeadwood: 80 }] : [],
    }, ended),
    id,
    gameId: 'gin',
    finishedAt: at,
  });
  const tie: Session = {
    ...session(3, { kind: 'custom', rules: { highWins: true, end: { type: 'rounds', value: 1 }, quickAdds: [] }, rounds: [[5, 5, 1]] }),
    id: 't',
    gameId: 'tpl',
    finishedAt: 5,
  };
  const sessions = [gin('a', 0, 1), gin('b', 0, 2), gin('c', 1, 3), gin('d', 0, 4), tie, gin('early', 0, 6, true, false)];

  const p0 = playerStats('p0', sessions);
  assert.equal(p0.played, 5);
  assert.equal(p0.wins, 3);
  assert.equal(p0.ties, 1);
  assert.equal(p0.losses, 1);
  assert.equal(p0.winRate, 0.6);
  assert.equal(p0.longestStreak, 2);
  assert.equal(p0.currentStreak, 0);
  assert.deepEqual(p0.recent.map((r) => r.outcome), ['win', 'win', 'loss', 'win', 'tie']);

  const ginRecord = p0.byGame.find((g) => g.gameId === 'gin')!;
  assert.equal(ginRecord.played, 4);
  assert.equal(ginRecord.wins, 3);
  assert.equal(ginRecord.best, 330);

  const vsP1 = p0.headToHead.find((h) => h.opponentId === 'p1')!;
  assert.deepEqual([vsP1.games, vsP1.wins, vsP1.losses], [5, 3, 1]);
  const vsP2 = p0.headToHead.find((h) => h.opponentId === 'p2')!;
  assert.deepEqual([vsP2.games, vsP2.wins, vsP2.losses], [1, 1, 0]);

  assert.equal(playerStats('p1', sessions).currentStreak, 0);
  assert.equal(playerStats('nobody', sessions).played, 0);
});

test('house rules: wizard point values', () => {
  const rules = { ...STANDARD_RULES.wizard, exactBase: 10, perTrick: 5, missPerTrick: 3 };
  assert.equal(wizardRoundScore(2, 2, rules), 20);
  assert.equal(wizardRoundScore(2, 0, rules), -6);
  const s = summarize(session(3, { kind: 'wizard', rules, rounds: [{ bids: [1, 0, 0], tricks: [1, 0, 0] }] }));
  assert.deepEqual(s.totals, [15, 10, 10]);
});

test('house rules: hearts moon, jack of diamonds and exact-landing reset', () => {
  const subtract = { ...STANDARD_RULES.hearts, moon: 'subtract' as const };
  assert.deepEqual(heartsRoundScores([0, 26, 0, 0], subtract), [0, -26, 0, 0]);

  const jack = { ...STANDARD_RULES.hearts, jackOfDiamonds: true };
  assert.deepEqual(heartsRoundScores([13, 5, 8, 0], jack, 3), [13, 5, 8, -10]);
  assert.deepEqual(heartsRoundScores([0, 26, 0, 0], jack, 1), [26, -10, 26, 26]);
  // The jack is ignored when the rule is off, or when nobody is recorded as taking it.
  assert.deepEqual(heartsRoundScores([13, 5, 8, 0], STANDARD_RULES.hearts, 3), [13, 5, 8, 0]);
  assert.deepEqual(heartsRoundScores([13, 5, 8, 0], jack, null), [13, 5, 8, 0]);

  const withJacks = heartsTotals(
    { kind: 'hearts', target: 100, rules: jack, rounds: [[13, 5, 8, 0], [0, 0, 13, 13]], jacks: [3, 0] },
    4,
  );
  assert.deepEqual(withJacks, [3, 5, 21, 3]);

  const reset = { ...STANDARD_RULES.hearts, resetOnExact: true };
  const landed: GameState = {
    kind: 'hearts',
    target: 50,
    rules: reset,
    rounds: [[20, 6, 0, 0], [5, 21, 0, 0], [25, 1, 0, 0]],
  };
  const s = summarize(session(4, landed));
  // The first player lands exactly on 50 and drops back to 25.
  assert.deepEqual(s.totals, [25, 28, 0, 0]);
  assert.equal(s.finished, false);

  const undone = undoLast({ kind: 'hearts', target: 100, rules: jack, rounds: [[13, 5, 8, 0], [0, 0, 13, 13]], jacks: [3, 0] });
  assert.deepEqual(undone.kind === 'hearts' && undone.jacks, [3]);
});

test('house rules: gin bonuses and shutout', () => {
  const rules = { ...STANDARD_RULES.gin, ginBonus: 20, undercutBonus: 10, boxBonus: 10, gameBonus: 50, shutoutDoubles: false };
  assert.equal(ginHandResult({ knocker: 0, type: 'gin', knockerDeadwood: 0, opponentDeadwood: 30 }, rules).points, 50);
  assert.equal(ginHandResult({ knocker: 0, type: 'knock', knockerDeadwood: 6, opponentDeadwood: 6 }, rules).points, 10);
  const hand = { knocker: 0, type: 'gin', knockerDeadwood: 0, opponentDeadwood: 30 } as const;
  const b = ginBreakdown({ kind: 'gin', target: 100, rules, hands: [hand, hand] });
  assert.deepEqual(b.final, [100 + 20 + 50, 0]);
});

test('house rules: saved changes overlay the standard rules', () => {
  const rules = resolveRules({ hearts: { ...STANDARD_RULES.hearts, target: 50 } });
  assert.equal(rules.hearts.target, 50);
  assert.deepEqual(rules.gin, STANDARD_RULES.gin);
  assert.equal(hasHouseRules('hearts', rules), true);
  assert.equal(hasHouseRules('gin', rules), false);
  assert.ok(describeRules('hearts', rules).some((line) => line.includes('reaches 50')));
  // Games saved before house rules existed score exactly as before.
  assert.deepEqual(heartsTotals({ kind: 'hearts', target: 100, rounds: [[0, 26, 0, 0]] }, 4), [26, 0, 26, 26]);
});

test('spades: making and missing a bid, bags and the bag penalty', () => {
  // Seats 0 and 2 are partners; seats 1 and 3 are partners.
  const round = { bids: [3, 4, 2, 3], blind: [false, false, false, false], tricks: [4, 3, 3, 3] };
  const a = spadesTeamHand(round, 0);
  assert.deepEqual([a.bid, a.tricks, a.points, a.bags, a.made], [5, 7, 52, 2, true]);
  const b = spadesTeamHand(round, 1);
  assert.deepEqual([b.bid, b.tricks, b.points, b.bags, b.made], [7, 6, -70, 0, false]);

  // Five hands of two bags each reach the ten-bag limit on the fifth.
  const score = spadesScore({ kind: 'spades', target: 500, rounds: Array.from({ length: 5 }, () => round) });
  assert.deepEqual(score.totals, [52 * 5 - 100, -350]);
  assert.deepEqual(score.bags, [0, 0]);
  assert.deepEqual(score.hands.map((h) => h.penalties[0]), [0, 0, 0, 0, 1]);
});

test('spades: nil, failed nil and blind nil', () => {
  const made = spadesTeamHand({ bids: [0, 6, 4, 3], blind: [false, false, false, false], tricks: [0, 6, 4, 3] }, 0);
  assert.deepEqual([made.bid, made.points, made.bags], [4, 140, 0]);

  // The nil bidder takes two tricks: minus 100, and those tricks are bags that don't help the partner's bid.
  const failed = spadesTeamHand({ bids: [0, 6, 4, 3], blind: [false, false, false, false], tricks: [2, 5, 3, 3] }, 0);
  assert.deepEqual([failed.tricks, failed.made, failed.points, failed.bags], [3, false, -100 + 2 - 40, 2]);

  const blind = spadesTeamHand({ bids: [0, 6, 4, 3], blind: [true, false, false, false], tricks: [0, 6, 4, 3] }, 0);
  assert.equal(blind.points, 240);

  const house = { target: 300, nilBonus: 50, allowBlindNil: false, blindNilBonus: 200, bagLimit: 0, bagPenalty: 100 };
  assert.equal(spadesTeamHand({ bids: [0, 6, 4, 3], blind: [false, false, false, false], tricks: [0, 6, 4, 3] }, 0, house).points, 90);
});

test('spades and euchre: partners share a total, a win and the dealer rotation', () => {
  const s = session(4, {
    kind: 'spades',
    target: 100,
    rounds: [{ bids: [6, 3, 6, 1], blind: [false, false, false, false], tricks: [6, 0, 6, 1] }],
  });
  const summary = summarize(s);
  // Ben and Dev bid 4 between them and took 1.
  assert.deepEqual(summary.totals, [120, -40, 120, -40]);
  assert.deepEqual(summary.winners, [0, 2]);
  const names = ['Ana', 'Ben', 'Cleo', 'Dev'];
  assert.deepEqual(standings(summary, names).map((x) => [x.label, x.total, x.won]), [
    ['Ana & Cleo', 120, true],
    ['Ben & Dev', -40, false],
  ]);
  assert.equal(winnerLine(summary, names), 'Ana & Cleo win');
  assert.equal(currentDealer(s), 1);

  // Winning alongside your partner counts as a win, not a tie.
  const done = { ...s, finishedAt: 1 };
  assert.equal(playerStats('p0', [done]).wins, 1);
  assert.equal(playerStats('p2', [done]).ties, 0);
  assert.equal(playerStats('p1', [done]).losses, 1);
});

test('euchre: points for making it, a march, going alone and a euchre', () => {
  assert.deepEqual(euchreHandResult({ makers: 0, alone: false, tricks: 3 }), { team: 0, points: 1, label: 'Made it' });
  assert.equal(euchreHandResult({ makers: 0, alone: false, tricks: 5 }).points, 2);
  assert.equal(euchreHandResult({ makers: 1, alone: true, tricks: 5 }).points, 4);
  assert.equal(euchreHandResult({ makers: 1, alone: true, tricks: 4 }).points, 1);
  assert.deepEqual(euchreHandResult({ makers: 1, alone: false, tricks: 2 }), { team: 0, points: 2, label: 'Euchred' });

  const s = summarize(
    session(4, {
      kind: 'euchre',
      target: 5,
      hands: [
        { makers: 0, alone: true, tricks: 5 },
        { makers: 0, alone: false, tricks: 1 },
        { makers: 1, alone: false, tricks: 3 },
      ],
    }),
  );
  assert.deepEqual(s.totals, [4, 3, 4, 3]);
  assert.equal(s.finished, false);
});

test('spades: passing a low bag limit twice in one hand counts both penalties', () => {
  const state: SpadesState = {
    kind: 'spades',
    target: 500,
    rules: { ...STANDARD_RULES.spades, bagLimit: 3 },
    rounds: [{ bids: [1, 3, 1, 3], blind: [false, false, false, false], tricks: [5, 2, 4, 2] }],
  };
  const score = spadesScore(state);
  assert.deepEqual(score.hands[0].penalties, [2, 0]);
  assert.equal(score.totals[0], score.hands[0].teams[0].points - 2 * STANDARD_RULES.spades.bagPenalty);
  assert.equal(score.bags[0], 1);
});
