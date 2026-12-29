import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CALC_START, formatNumber, pendingText, pressKey, type CalcKey } from './calculator';

const run = (keys: string) =>
  keys
    .split(' ')
    .filter(Boolean)
    .reduce((state, key) => pressKey(state, key as CalcKey), CALC_START);

test('calculator: adds up a hand of cards', () => {
  assert.equal(run('1 3 + 2 0 + 5 0 =').display, '83');
  assert.equal(run('7 + 8 + 9').display, '9');
  assert.equal(pendingText(run('7 + 8 + 9')), '15 +');
});

test('calculator: the four operations, left to right', () => {
  assert.equal(run('9 - 1 2 =').display, '-3');
  assert.equal(run('6 * 7 =').display, '42');
  assert.equal(run('1 0 / 4 =').display, '2.5');
  // Applied as typed, like a pocket calculator: (2 + 3) x 4.
  assert.equal(run('2 + 3 * 4 =').display, '20');
});

test('calculator: decimals, sign, percent and backspace', () => {
  assert.equal(run('. 1 + . 2 =').display, '0.3');
  assert.equal(run('1 . 5 . 5').display, '1.55');
  assert.equal(run('5 sign').display, '-5');
  assert.equal(run('5 sign sign').display, '5');
  assert.equal(run('2 0 0 * 1 5 percent =').display, '30');
  assert.equal(run('1 2 3 back').display, '12');
  assert.equal(run('7 back').display, '0');
  assert.equal(run('0 0 7').display, '7');
});

test('calculator: changing operator, repeated equals and clearing', () => {
  assert.equal(run('8 + - 3 =').display, '5');
  assert.equal(run('8 + 2 = =').display, '10');
  // A result can be carried straight into the next sum.
  assert.equal(run('8 + 2 = * 3 =').display, '30');
  // Typing a number after a result starts a new sum.
  assert.equal(run('8 + 2 = 4 + 1 =').display, '5');
  assert.deepEqual(run('8 + 2 clear'), CALC_START);
});

test('calculator: dividing by zero shows an error and then recovers', () => {
  const broken = run('5 / 0 =');
  assert.equal(broken.display, 'Error');
  assert.equal(pressKey(broken, '4').display, '4');
  assert.equal(run('5 / 0 = 6 + 1 =').display, '7');
});

test('calculator: long entries stop at twelve digits', () => {
  assert.equal(run('1 2 3 4 5 6 7 8 9 0 1 2 3 4').display, '123456789012');
  assert.equal(formatNumber(1 / 3), '0.333333333333');
});

test('calculator: a percentage is applied when another operator follows', () => {
  assert.equal(run('5 0 * 1 0 percent - 3 =').display, '2');
  assert.equal(run('2 0 0 + 1 0 percent + 5 =').display, '205.1');
  assert.equal(pendingText(run('5 0 * 1 0 percent -')), '5 −');
});
