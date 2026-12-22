import { test } from 'node:test';
import assert from 'node:assert/strict';
import Decimal from 'decimal.js';
import {
  calculate,
  initialCalculator,
  displayState,
  formatNumber,
  evaluateExpression as evaluate,
  readHistory,
  timeline,
} from './calculator.js';

function run(...commands) {
  return commands.reduce((s, cmd) => {
    if (typeof cmd === 'string' && /^\d[\d.]*$/.test(cmd)) {
      for (const digit of cmd)
        s = calculate(s, { action: digit === '.' ? 'decimal' : 'digit', value: digit });
      return s;
    }
    const [action, value] = cmd.split(':');
    return calculate(s, { action, value });
  }, initialCalculator);
}

for (const [source, expected] of [
  ['0.1 + 0.2', '0.3'],
  ['9007199254740993-9007199254740992', '1'],
  ['2+3*4', '14'],
  ['(2+3)×4', '20'],
  ['2^3^2', '512'],
  ['(-2)^3', '-8'],
  ['-2^2', '-4'],
  ['2^-3', '0.125'],
  ['0^4', '0'],
  ['10!', '3628800'],
  ['sqrt(81)+cbrt(-8)', '7'],
  ['log2(8)+log(1000)', '6'],
  ['ln(e)', '1'],
  ['sin(180)', '0'],
  ['cos(90)', '0'],
  ['sin(30)', '0.5'],
  ['atan(1)', '45'],
  ['asin(-1)', '-90'],
  ['acos(0)', '90'],
  ['1e-12*1e12', '1'],
  ['1e500 / 1e499', '10'],
  ['3.5÷0.5', '7'],
])
  test('expression ' + source, () => assert.equal(evaluate(source), expected));

test('radian functions handle exact axes and constants', () => {
  const rad = { degrees: false };
  assert.equal(evaluate('sin(pi)', rad), '0');
  assert.equal(evaluate('cos(π/2)', rad), '0');
  assert.throws(() => evaluate('tan(pi/2)', rad), /undefined/);
  assert.equal(formatNumber(evaluate('atan(1)', rad), 12), '0.785398163397');
});
test('large positive and negative exponentials retain useful precision', () => {
  assert.equal(formatNumber(evaluate('exp(101)'), 10), '7.307059979e+43');
  assert.equal(formatNumber(evaluate('exp(-100)'), 10), '3.720075976e-44');
  assert.equal(formatNumber(evaluate('ln(1e200)'), 10), '460.5170185');
});
test('reject invalid syntax and unsupported operations', () => {
  for (const x of [
    '',
    '()',
    '2(3)',
    '2+',
    '1.2.3',
    'log(0)',
    'ln(-2)',
    'sqrt(-1)',
    'tan(90)',
    'tan(-270)',
    '1/0',
    '0^0',
    '0^-2',
    '(-1)^0.5',
    'asin(2)',
    'acos(-2)',
    '1001!',
    '(-3)!',
    '2.2!',
    '1e99999',
    '1e-99999',
    'Ans',
    'a=2',
    'cos(1,2)',
    'abc(1)',
    'console.log(1)',
    '1;2',
    '2'.repeat(513),
  ])
    assert.throws(() => evaluate(x), x);
});
test('the keypad stays sequential and replaces a pending operator', () => {
  assert.equal(run('2', 'operator:add', '3', 'operator:mul', '4', 'equals').current, '20');
  assert.equal(run('8', 'operator:sub', 'operator:div', '2', 'equals').current, '4');
});
test('repeated equals and negative integer powers', () => {
  assert.equal(run('2', 'operator:add', '3', 'equals', 'equals').current, '8');
  assert.equal(run('2', 'negate', 'operator:pow', '3', 'equals').current, '-8');
});
test('pending binary operation survives a scientific function', () => {
  const s = run('2', 'operator:add', '9', 'unary:sqrt', 'equals');
  assert.equal(s.current, '5');
  assert.equal(s.history[0].expression, '2 + sqrt(9)');
});
test('chain precision is independent of display precision', () => {
  const s = run('1', 'operator:div', '3', 'equals');
  assert.equal(displayState(s, 6).result, '0.333333');
  assert.equal(displayState(s, 16).result, '0.3333333333333333');
  assert.equal(
    displayState(run('1', 'operator:div', '3', 'equals', 'operator:mul', '3', 'equals'), 12).result,
    '1',
  );
  assert.equal(Decimal.precision, 20);
});
test('percentage respects context', () => {
  assert.equal(run('200', 'operator:add', '15', 'percent', 'equals').current, '230');
  assert.equal(run('200', 'operator:sub', '15', 'percent', 'equals').current, '170');
  assert.equal(run('200', 'operator:mul', '15', 'percent', 'equals').current, '30');
  assert.equal(run('200', 'operator:div', '25', 'percent', 'equals').current, '800');
  assert.equal(run('20', 'percent').current, '0.2');
});
test('auto SI never rescales stored operands', () => {
  const s = run('1500', 'prefix:SI');
  assert.equal(displayState(s, 10).result, '1.5 k');
  assert.equal(s.current, '1500');
  assert.equal(run('1500', 'prefix:SI', 'operator:add', '2', 'equals').current, '1502');
  assert.equal(run('2', 'operator:mul', '5', 'prefix:µ', 'equals').current, '0.00001');
});
test('memory, temp and Ans survive AC and enter pending calculations', () => {
  const s = run(
    '8',
    'mem:add',
    '3',
    'mem:sub',
    'temp:store',
    'clear',
    'mem:recall',
    'operator:add',
    'temp:recall',
    'equals',
  );
  assert.equal(s.current, '8');
  assert.equal(evaluate('M+T+Ans', s), '16');
  assert.equal(run('2', 'unary:square', 'clear', '3', 'operator:add', 'ans', 'equals').current, '7');
});
test('invalid operations are recoverable and not recorded', () => {
  const s = run('2', 'operator:div', '0', 'equals');
  assert.match(s.error, /zero/);
  assert.equal(s.history.length, 0);
  assert.equal(run('2', 'operator:div', '0', 'equals', '4', 'equals').current, '0.5');
  assert.match(run('0', 'unary:inv').error, /zero/);
  assert.equal(run('1', 'negate', 'backspace', '2').current, '2');
});
test('history recall and bounds', () => {
  let s = initialCalculator;
  for (let i = 1; i <= 70; i++) s = calculate(s, { action: 'formula', value: String(i) });
  assert.equal(s.history.length, 50);
  assert.equal(s.history.at(-1).result, '21');
  assert.deepEqual(readHistory(JSON.stringify(s.history)), s.history);
  assert.deepEqual(readHistory('invalid'), []);
  assert.deepEqual(readHistory('[null,{},{"expression":"bad","result":"Infinity"}]'), []);
});
test('undo, redo, branching and history deletion', () => {
  let s = { past: [], present: initialCalculator, future: [] };
  const go = (action, value) => (s = timeline(s, { action, value }));
  go('formula', '1+2');
  go('undo');
  assert.equal(s.present.current, '');
  go('redo');
  assert.equal(s.present.current, '3');
  go('undo');
  go('digit', '4');
  assert.equal(s.future.length, 0);
  go('formula', '2*3');
  go('forget');
  go('undo');
  assert.equal(s.present.history.length, 0);
});
test('input limits and repeated decimal points', () => {
  assert.equal(run('1.2.3').current, '1.23');
  assert.match(run('1'.repeat(101)).error, /limited/);
  assert.equal(run('operator:sub', '2', 'operator:add', '5', 'equals').current, '3');
});
test('inverse trigonometry does not turn a pole into a finite tangent', () => {
  assert.throws(() => evaluate('tan(acos(0))'), /undefined/);
  assert.equal(evaluate('tan(-45)'), '-1');
  assert.equal(evaluate('asin(0.5)'), '30');
  assert.equal(evaluate('acos(-0.5)'), '120');
});
test('modulo works for both keypad and expressions', () => {
  assert.equal(evaluate('18 mod 5 + 1'), '4');
  assert.equal(run('18', 'operator:mod', '5', 'equals').current, '3');
  assert.throws(() => evaluate('1 mod 0'), /zero/);
});
