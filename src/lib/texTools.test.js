import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from './texCatalog.js';
import { render, readMacros, diagnose, libraryItems, matrixTex } from './texTools.js';

test('every symbol and template has a valid preview', () => {
  for (const item of catalog) assert.match(render(item.cmd, false), /class="katex"/);
});
test('diagnostics locate a missing brace and propose only valid repairs', () => {
  const result = diagnose('a+\n\\frac{1}{x', true, {});
  assert.equal(result.line, 2);
  assert.equal(result.column, 11);
  assert.equal(result.fix, 'a+\n\\frac{1}{x}');
  assert.equal(diagnose('x^2^3').fix, undefined);
  assert.match(diagnose('x^2^3').hint, /braces/);
  assert.ok(diagnose('\\frac{a}').hint);
  assert.equal(diagnose('\\sqr{4}').fix, undefined);
  assert.equal(diagnose('\\begin{matrix}1\\end{cases}').fix, '\\begin{matrix}1\\end{matrix}');
});
test('macros are local and malformed definitions fail clearly', () => {
  const defs = readMacros('\\RR = \\mathbb{R}\n\\half = \\frac{#1}{2}');
  assert.ok(render('\\RR + \\half{x}', true, defs));
  assert.throws(() => render('\\half{x}'));
  assert.throws(() => readMacros('broken'));
  assert.doesNotMatch(render('\\href{https://example.org}{x}'), /<a /);
});
test('matrix and multiline environments render', () => {
  for (const env of [
    'matrix',
    'bmatrix',
    'Bmatrix',
    'pmatrix',
    'vmatrix',
    'Vmatrix',
    'cases',
    'system',
    'aligned',
  ]) {
    const s = matrixTex(env, 2, 2, { '0,0': 'x', '1,1': '3' });
    assert.ok(render(s));
    assert.match(s, /x &/);
  }
});
test('formula library validates imported entries', () => {
  assert.throws(() => libraryItems({}));
  assert.throws(() => libraryItems([{ title: 'bad', tex: 42 }]));
  assert.equal(libraryItems([{ title: 'Euler', tex: 'e', favorite: true }])[0].favorite, true);
});

test('command names are never guessed and extra braces are never silently removed', () => {
  for (const command of ['\\sqr{4}', '\\farc{1}{2}', '\\infinity', 'x}', 'x^2^3', 'x_1_2']) {
    const result = diagnose(command);
    assert.ok(result.message);
    assert.equal(result.fix, undefined);
  }
});
test('every offered syntax fix renders successfully', () => {
  for (const sample of ['\\frac{1}{x', '\\sqrt{\\frac{x}{2', '\\begin{matrix}1\\end{cases}']) {
    const { fix } = diagnose(sample);
    assert.ok(fix);
    assert.ok(render(fix));
  }
});
test('systems and aligned derivations insert exactly one equals sign per row', () => {
  for (const env of ['system', 'aligned']) {
    const source = matrixTex(env, 2, 2, { '0,0': 'x', '0,1': '5', '1,0': 'y', '1,1': '7' });
    assert.match(source, /x & = 5/);
    assert.match(source, /y & = 7/);
    assert.ok(render(source));
  }
});
test('cell contents cannot add unintended rows or columns', () => {
  for (const value of ['a&b', 'x\\\\y']) assert.throws(() => matrixTex('matrix', 1, 1, { '0,0': value }));
  assert.ok(render(matrixTex('matrix', 1, 1, { '0,0': '\\text{A \\& B}' })));
});
test('recursive macro errors leave subsequent formulas usable', () => {
  const defs = readMacros('\\loopTest = \\loopTest');
  assert.ok(diagnose('\\loopTest', true, defs).message);
  assert.ok(diagnose('x^2', true, defs).html);
});
test('JSON import rejects oversized and partially invalid lists atomically', () => {
  const valid = { title: 'A', tex: 'x' };
  assert.throws(() => libraryItems([valid, null]));
  assert.throws(() => libraryItems(Array(501).fill(valid)));
  assert.throws(() => libraryItems([{ title: 'A', tex: 'a'.repeat(20001) }]));
  assert.equal(libraryItems(Array(500).fill(valid)).length, 500);
});
