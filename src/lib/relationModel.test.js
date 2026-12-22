import test from 'node:test';
import assert from 'node:assert/strict';
import { createModel, bindModel, compensate } from './relationModel.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b);

test('quadratic separates actual and first order changes', () => {
  const model = bindModel(createModel('A^2', 'A', 'B'), {});
  const s = model.scenario(1, 1);
  close(s.actual, 1.0201);
  close(s.estimate, 1.02);
  assert.equal(s.rows[0].elasticity, 2);
  assert.ok(Number.isNaN(model.scenario(0, 10).rows[0].ratio));
});

test('pendulum excludes pi, compensates one variable and restores baseline', () => {
  const model = createModel('2*pi*sqrt(L/g)', 'L', 'T');
  const bound = bindModel(model, {g:9.81});
  const {rows,base} = bound.scenario(1, 300);
  assert.deepEqual(rows.map(r => r.power), [0.5,-0.5]);
  const g = compensate(rows[0], rows[1], 4);
  close(g, 39.24);
  close(bindModel(model, {g}).f(4), base);
  close(bound.f(1), base);
});

test('gravity shows inverse square scaling and independent partials', () => {
  const bound = bindModel(createModel('G*m1*m2/r^2', 'r', 'F'), {G:1,m1:3,m2:4});
  const {rows, actual} = bound.scenario(2, 100);
  assert.deepEqual(rows.map(r => r.power), [-2,1,1,1]);
  close(rows[0].ratio, 0.25);
  close(rows[2].rate, 1);
  close(actual, 0.75);
});

test('local unit elasticity does not imply global proportionality', () => {
  const {rows} = bindModel(createModel('A^2+1','A','B'), {}).scenario(1,10);
  close(rows[0].elasticity, 1);
  assert.ok(Number.isNaN(rows[0].power));
});

test('reject assignments, output references and unknown functions', () => {
  for (const expression of ['A=2','A+B','unknown(A)']) {
    assert.throws(() => createModel(expression,'A','B'));
  }
});

test('invalid real domain and zero denominators stay undefined', () => {
  assert.ok(Number.isNaN(bindModel(createModel('sqrt(A)','A','B'),{}).f(-1)));
  assert.ok(Number.isNaN(bindModel(createModel('1/A','A','B'),{}).f(0)));
});

test('parenthesized negative exponent preserves scaling', () => {
  assert.equal(createModel('A^(-2)', 'A', 'B').variables[0].power, -2);
});
