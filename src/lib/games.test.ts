import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BUILT_IN_GAMES, orderGames } from './games';
import type { GameDef } from './types';

const template = (id: string): GameDef => ({ id, name: id, kind: 'custom', builtIn: false, minPlayers: 2, maxPlayers: 6, blurb: '' });
const ids = (games: GameDef[]) => games.map((g) => g.id);

test('game order: untouched until the user rearranges', () => {
  const games = [...BUILT_IN_GAMES, template('golf')];
  assert.deepEqual(ids(orderGames(games, undefined)), ids(games));
  assert.deepEqual(ids(orderGames(games, [])), ids(games));
});

test('game order: follows the saved order, with new templates at the bottom', () => {
  const games = [...BUILT_IN_GAMES.slice(0, 3), template('golf')];
  const saved = ['golf', 'hearts', 'wizard', 'cribbage'];
  assert.deepEqual(ids(orderGames(games, saved)), saved);

  // A template added after the order was saved goes last, even though a custom game sits first.
  const withNew = [...games, template('farkle')];
  assert.deepEqual(ids(orderGames(withNew, saved)), [...saved, 'farkle']);

  // Ids of deleted games left in the saved order are ignored.
  assert.deepEqual(ids(orderGames(games.slice(0, 3), ['golf', 'cribbage', 'wizard', 'hearts'])), ['cribbage', 'wizard', 'hearts']);
});
