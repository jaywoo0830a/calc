import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown } from '../viewer/markdownMath.js';

function equations(html) {
  return Array.from(html.matchAll(/<annotation encoding="application\/x-tex">([\s\S]*?)<\/annotation>/g), (m) => m[1]);
}

test('TeX bars and literal code are preserved in aligned GFM headers and cells', () => {
  const html = renderMarkdown([
    '| $|x|$ | Probability | Code |',
    '| :--- | :---: | ---: |',
    '| $\\|v\\|$ | $$P(A | B)$$ | `$a|b$` |',
    '| $\\left|y\\right|$ | $a$ and $b$ | A \\| B |',
  ].join('\n'));
  assert.deepEqual(equations(html), ['|x|', '\\|v\\|', 'P(A | B)', '\\left|y\\right|', 'a', 'b']);
  assert.equal((html.match(/aria-haspopup="dialog"/g) || []).length, 6);
  assert.equal((html.match(/<td /g) || []).length, 6);
  assert.match(html, /<td align="center"><span class="md-math md-math--display" role="button"/);
  assert.match(html, /<td align="right"><code>\$a\|b\$<\/code><\/td>/);
  assert.match(html, /<td align="right">A \| B<\/td>/);
  assert.ok(!html.includes('\0'));
});

test('currency and missing delimiters cannot consume neighboring cells or rows', () => {
  const html = renderMarkdown([
    'Price | Value | Note',
    '--- | --- | ---',
    '$10 | $|x|$ | first',
    '$bad | $P(A | B)$ | second',
    '$$bad | $y$ | third',
    '\\$20 | $z$ | fourth',
    '',
    'After $w$.',
  ].join('\n'));
  assert.deepEqual(equations(html), ['|x|', 'P(A | B)', 'y', 'z', 'w']);
  assert.equal((html.match(/<tr>/g) || []).length, 5);
  for (const value of ['$10', '$bad', '$$bad', '$20', 'first', 'second', 'third', 'fourth']) {
    assert.ok(html.includes(`<td>${value}</td>`), value);
  }
});

test('display equations next to a table stay outside it and inside table rows stay in their cells', () => {
  const html = renderMarkdown([
    '$$a$$',
    '| A | B |',
    '| --- | --- |',
    '| $$b$$ | **$c$** |',
    '$$',
    'd + e',
    '- f',
    '$$',
    'After.',
  ].join('\n'));
  const [before, table, after] = html.split(/<\/?table>/);
  assert.deepEqual(equations(before), ['a']);
  assert.deepEqual(equations(table), ['b', 'c']);
  assert.deepEqual(equations(after), ['d + e\n- f']);
  assert.match(after, /<p>After\.<\/p>/);
});

test('code fences, image alt text and literal dollar signs do not create formula actions', () => {
  const html = renderMarkdown([
    '```text', '$$', '| x | $notMath$ |', '```', '',
    '| Label | Value |', '| --- | --- |',
    '| `$` | $x^2$ |',
    '| ![cost $5$](picture.svg) | %%MATH0%% |',
    '', '$$unfinished',
  ].join('\n'));
  assert.deepEqual(equations(html), ['x^2']);
  assert.match(html, /<code>\$<\/code>/);
  assert.match(html, /alt="cost \$5\$"/);
  assert.match(html, /%%MATH0%%/);
  assert.match(html, /\$\$unfinished/);
  assert.equal((html.match(/aria-haspopup="dialog"/g) || []).length, 1);
});

test('math continuation lines are kept together and regular lists still parse', () => {
  const html = renderMarkdown([
    'Before $x', '+ y$ after', '',
    'Costs $5 and $10. $$unfinished then $z$.', '',
    'List after $a$:', '- item $b$', '- item $c$',
  ].join('\n'));
  assert.deepEqual(equations(html), ['x\n+ y', 'z', 'a', 'b', 'c']);
  assert.match(html, /Costs \$5 and \$10\. \$\$unfinished/);
  assert.equal((html.match(/<li>/g) || []).length, 2);
});
