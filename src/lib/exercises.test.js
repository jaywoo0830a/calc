import test from 'node:test';
import assert from 'node:assert/strict';
import { stats, select, normalized, shuffle, weeklyHistory } from '../problems/model.js';
const attempt = (status) => ({ status });
const a = {
  id: 'a',
  status: 'wrong',
  archiveId: 'a',
  doc_path: 'test',
  page: 2,
  offset: 0,
  history: [attempt('wrong'), { status: 'wrong', reason: 'Strategy' }],
  due: '2026-01-01T00:00:00Z',
};
const b = {
  ...a,
  id: 'b',
  page: 1,
  status: 'correct',
  history: [attempt('correct')],
  due: '2026-01-02T00:00:00Z',
};
const c = { ...a, id: 'c', archiveId: 'b', status: 'untried', saved: true, history: [], due: null };
const all = [a, b, c];
test('accuracy excludes unsure and untried while counting every actual answer', () => {
  assert.deepEqual(stats([...a.history, ...b.history, attempt('unsure'), attempt('untried')]), {
    wrong: 2,
    correct: 1,
    unsure: 1,
    accuracy: '33%',
  });
  assert.equal(stats([attempt('unsure')]).accuracy, '—');
});
test('scope includes archive identity, and repeated and due filters use independent criteria', () => {
  assert.deepEqual(select(all, { scope: 'Document', archiveId: 'a', doc_path: 'test' }), [b, a]);
  assert.deepEqual(select(all, { scope: 'Page', archiveId: 'a', doc_path: 'test', page: 2 }), [a]);
  assert.deepEqual(select(all, { filter: 'Due', now: Date.parse(a.due) }), [a]);
  assert.deepEqual(select(all, { filter: 'Repeated' }), [a]);
  assert.deepEqual(select(all, { filter: 'Saved' }), [c]);
  assert.deepEqual(select(all, { query: 'strategy' }), [a]);
  assert.deepEqual(select(all, { sort: 'Lowest accuracy' }), [a, b, c]);
  assert.deepEqual(new Set(shuffle(all)), new Set(all));
  assert.deepEqual(all, [a, b, c]);
});
test('PDF selection stays in bounds across offsets and zoom levels', () => {
  const first = normalized(
    { left: 25, right: 150, top: 20, bottom: 60 },
    { left: 50, top: 10, width: 200, height: 100 },
  );
  assert.deepEqual(first, { x: 0, w: 0.5, y: 0.1, h: 0.4 });
  assert.deepEqual(
    normalized({ left: 0, right: 200, top: 40, bottom: 120 }, { left: 0, top: 20, width: 400, height: 200 }),
    first,
  );
});
test('weekly history includes empty weeks and excludes records before the window', () => {
  const now = new Date(2026, 1, 11, 12);
  const events = [new Date(2026, 1, 8, 16), new Date(2026, 1, 9, 0), new Date(2025, 1, 2, 2)].map((at) => ({
    at: at.toISOString(),
    status: 'correct',
  }));
  const weeks = weeklyHistory(events, now);
  assert.deepEqual(
    weeks.map((w) => w.total),
    [0, 0, 0, 0, 0, 0, 1, 1],
  );
});
