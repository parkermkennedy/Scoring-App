import assert from 'node:assert/strict';
import { test } from 'node:test';

import { backupFileName, makeBackup, parseBackup } from './backup';
import type { Data } from './types';

const data: Data = {
  players: [{ id: 'p1', name: 'Ana', color: 0 }],
  templates: [],
  sessions: [
    {
      id: 's1',
      gameId: 'hearts',
      players: [{ id: 'p1', name: 'Ana' }],
      createdAt: 1,
      updatedAt: 2,
      finishedAt: null,
      endedManually: false,
      dealer: { first: 0, adjust: 0 },
      state: { kind: 'hearts', target: 100, rounds: [] },
    },
  ],
  houseRules: { euchre: { target: 7, marchPoints: 2, lonerPoints: 4, euchrePoints: 2 } },
  settings: { theme: 'dark' },
};

test('backup: a saved backup restores exactly what was saved', () => {
  const restored = parseBackup(makeBackup(data, 1700000000000));
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.deepEqual(restored.data, data);
  assert.deepEqual(restored.summary, { players: 1, templates: 0, games: 1, exportedAt: 1700000000000 });
});

test('backup: other files are refused without touching anything', () => {
  assert.equal(parseBackup('not json at all').ok, false);
  assert.equal(parseBackup('{"hello":"world"}').ok, false);
  assert.equal(parseBackup(JSON.stringify({ kind: 'scorekeeper-backup', version: 1, data: { players: 'x', templates: [], sessions: [] } })).ok, false);
  assert.equal(parseBackup(JSON.stringify({ kind: 'scorekeeper-backup', version: 1, data: { players: [{ id: 1 }], templates: [], sessions: [] } })).ok, false);
  const newer = parseBackup(JSON.stringify({ kind: 'scorekeeper-backup', version: 99, data: { players: [], templates: [], sessions: [] } }));
  assert.equal(newer.ok, false);
  assert.match(newer.ok ? '' : newer.error, /newer version/);
});

test('backup: file name carries the date', () => {
  assert.equal(backupFileName(Date.UTC(2026, 11, 1, 12)), 'scorekeeper-backup-2026-12-01.json');
});

test('backup: games that could not be scored are refused', () => {
  const [good] = data.sessions;
  const restore = (session: unknown) =>
    parseBackup(JSON.stringify({ kind: 'scorekeeper-backup', version: 2, data: { ...data, sessions: [session] } })).ok;
  const players = [1, 2, 3, 4].map((n) => ({ id: `p${n}`, name: `P${n}` }));
  assert.equal(restore(good), true);
  assert.equal(restore({ ...good, state: {} }), false);
  assert.equal(restore({ ...good, state: { kind: 'toString' } }), false);
  assert.equal(restore({ ...good, players: [] }), false);
  // One score per player, all of them numbers.
  assert.equal(restore({ ...good, state: { kind: 'hearts', target: 100, rounds: [[26, 0]] } }), false);
  assert.equal(restore({ ...good, state: { kind: 'hearts', target: 100, rounds: [[null]] } }), false);
  assert.equal(restore({ ...good, state: { kind: 'cribbage', target: 121, dealer: 0, pegs: [{ player: 3, points: 2 }] } }), false);
  assert.equal(restore({ ...good, state: { kind: 'custom', rounds: [] } }), false);
  const spades = { kind: 'spades', target: 500, rounds: [{ bids: [3, 3, 3, 3], blind: [false, false, false, false], tricks: null }] };
  assert.equal(restore({ ...good, players, state: spades }), true);
  assert.equal(restore({ ...good, state: spades }), false);
});
