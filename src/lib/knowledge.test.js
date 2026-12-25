import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, compareLinks, suggestPair, matches } from '../concepts/model.js';
import { renderMathText } from './mathText.js';

const nodes = [
  { id: 'a', label: 'A', tags: ['Physics'] },
  { id: 'b', label: 'B', tags: ['Physics'] },
  { id: 'c', label: 'C', tags: ['Economics'] },
  { id: 'd', label: 'D', tags: ['Analysis'] },
];
const edge = { id: 'ab', source: 'a', target: 'b', relation: 'explains' };
const data = { nodes, edges: [edge], cards: [], attachments: [], problems: [] };

test('a link belongs to both neighborhoods but gets one separate review', () => {
  const m = buildIndex(data);
  assert.equal(m.adj.get('a')[0], edge);
  assert.equal(m.adj.get('b')[0], edge);
  assert.deepEqual(m.isolated, nodes.slice(2));
  assert.deepEqual(m.queue, ['n:a', 'e:ab', 'n:b', 'n:c', 'n:d']);
});
test('due cards precede new ones, errors have priority, future dates stay out', () => {
  const cards = [
    { subject: 'n:a', rating: 'Good', due: '2026-01-10T00:00Z' },
    { subject: 'n:c', rating: 'Again', due: '2026-01-11T00:00Z' },
    { subject: 'e:ab', rating: 'Hard', due: '2026-01-10T00:01Z' },
  ];
  const m = buildIndex(
    {
      ...data,
      cards,
      attachments: [
        { subject: 'e:ab', problem: 'p' },
        { subject: 'n:d', problem: 'q' },
      ],
      problems: [
        { id: 'p', status: 'wrong' },
        { id: 'q', status: 'correct' },
      ],
    },
    Date.parse('2026-01-10T00:01Z'),
  );
  assert.deepEqual(m.queue, ['e:ab', 'n:a', 'n:b', 'n:d']);
  assert.deepEqual(m.weak, ['n:c', 'e:ab']);
  assert.deepEqual(m.wrong, ['e:ab']);
});
test('bridge prefers a new connection across collections', () => {
  const m = buildIndex(data);
  assert.deepEqual(suggestPair(m, nodes[0]), [nodes[0], nodes[2]]);
  assert.equal(suggestPair(m)[0], nodes[2]);
});
test('rebuild compares both direction and predicate', () => {
  const reverse = { source: 'b', target: 'a', relation: 'explains' };
  const changed = { ...edge, relation: 'uses' };
  assert.deepEqual(compareLinks([edge], [reverse, changed]), {
    matched: [],
    extra: [reverse, changed],
    missed: [edge],
  });
  assert.deepEqual(compareLinks([edge], [edge]), { matched: [edge], extra: [], missed: [] });
});
test('search includes source text, collections and boundaries', () => {
  assert.ok(matches(nodes[0], 'phys'));
  assert.ok(matches({ quote: 'Temperature' }, ' TEMP '));
  assert.ok(matches({ boundary: 'Outside domain' }, 'domain'));
  assert.ok(matches({ filePath: 'book/unit.pdf' }, 'unit'));
});
test('notes render math without activating HTML or trusted LaTeX commands', () => {
  assert.match(renderMathText('$a+b$'), /katex/);
  assert.doesNotMatch(renderMathText('<img src=x> $\\href{https://example.com}{x}$'), /<img|<a /);
});
