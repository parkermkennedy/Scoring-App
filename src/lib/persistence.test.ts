import assert from 'node:assert/strict';
import { test } from 'node:test';

import { EMPTY, initialState, touch } from './data';
import { BUILT_IN_GAMES } from './games';
import { STORAGE_KEY, createPersistence } from './persistence';
import { STANDARD_RULES } from './rules';
import type { Data, Session } from './types';

function fakeStorage(initial: string | null) {
  const box = { value: initial, failReads: false };
  return {
    box,
    storage: {
      getItem: async (key: string) => {
        assert.equal(key, STORAGE_KEY);
        if (box.failReads) throw new Error('read failed');
        return box.value;
      },
      setItem: async (_key: string, value: string) => {
        box.value = value;
      },
      removeItem: async () => {
        box.value = null;
      },
    },
  };
}

const saved: Data = { players: [{ id: 'p1', name: 'Ana', color: 3 }], templates: [], sessions: [] };

test('persistence: a first launch starts empty and can save', async () => {
  const { box, storage } = fakeStorage(null);
  const p = createPersistence(storage);
  assert.deepEqual(await p.load(), EMPTY);
  await p.save(saved);
  assert.deepEqual(JSON.parse(box.value!), saved);
});

test('persistence: damaged data is reported and never overwritten', async () => {
  for (const raw of ['{"players":[{"id":"p1"', 'null', '[]', '{"players":"x"}', '{"sessions":[{"id":"s"}]}']) {
    const { box, storage } = fakeStorage(raw);
    const p = createPersistence(storage);
    await assert.rejects(p.load());
    await p.save(EMPTY);
    assert.equal(box.value, raw);
    assert.equal(await p.readRaw(), raw);
  }
});

test('persistence: a failed read keeps the data, and trying again brings it back', async () => {
  const { box, storage } = fakeStorage(JSON.stringify(saved));
  const p = createPersistence(storage);
  box.failReads = true;
  await assert.rejects(p.load());
  await p.save(EMPTY);
  box.failReads = false;
  assert.deepEqual(await p.load(), saved);
});

test('persistence: starting fresh erases the data and allows saving again', async () => {
  const { box, storage } = fakeStorage('broken');
  const p = createPersistence(storage);
  await assert.rejects(p.load());
  await p.erase();
  assert.deepEqual(await p.load(), EMPTY);
  await p.save(saved);
  assert.deepEqual(JSON.parse(box.value!), saved);
});

const session = (over: Partial<Session> = {}): Session => ({
  id: 's1',
  gameId: 'hearts',
  players: ['Ana', 'Ben', 'Cy'].map((name) => ({ id: name, name })),
  createdAt: 1,
  updatedAt: 1,
  finishedAt: null,
  endedManually: false,
  dealer: null,
  state: { kind: 'hearts', target: 26, rounds: [] },
  ...over,
});

test('persistence: data from before colours, dealers and rule snapshots still loads', async () => {
  const { dealer: _dealer, ...old } = session();
  const { storage } = fakeStorage(JSON.stringify({ players: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Ben' }], sessions: [old] }));
  const data = await createPersistence(storage).load();
  assert.deepEqual(data.players.map((p) => p.color), [0, 1]);
  assert.deepEqual(data.sessions[0].dealer, { first: 0, adjust: 0 });
  assert.deepEqual(data.templates, []);
});

test('persistence: a new game of every built-in kind saves and loads', async () => {
  const sessions = BUILT_IN_GAMES.map((game) =>
    session({
      id: game.id,
      gameId: game.id,
      players: Array.from({ length: game.minPlayers }, (_, i) => ({ id: `p${i}`, name: `P${i}` })),
      state: initialState(game, STANDARD_RULES),
    }),
  );
  const { storage } = fakeStorage(JSON.stringify({ ...EMPTY, houseRules: STANDARD_RULES, sessions }));
  assert.deepEqual((await createPersistence(storage).load()).sessions, JSON.parse(JSON.stringify(sessions)));
});

test('sessions: finishedAt follows the score, and is kept once set', () => {
  const over = session({ state: { kind: 'hearts', target: 26, rounds: [[26, 0, 0]] } });
  assert.equal(touch(session()).finishedAt, null);
  assert.ok(touch(over).finishedAt);
  assert.equal(touch({ ...over, finishedAt: 5 }).finishedAt, 5);
  assert.equal(touch({ ...over, finishedAt: 5, state: { ...over.state, rounds: [] } as Session['state'] }).finishedAt, null);
});
