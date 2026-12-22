import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSession, readSnapshot, remember, key, backupKey } from './texStorage.js';

const item = {
  title: 'Valid',
  tex: 'x^2',
  folder: 'Math',
  tags: 'curve',
  favorite: true,
  macros: '\\RR = \\mathbb{R}',
};
function memory(raw = null) {
  const data = new Map([[key, raw]]);
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
}
test('an empty profile has independent, editable defaults', () => {
  const first = readSnapshot(null);
  first.state.library.push(item);
  assert.deepEqual(readSnapshot(null).state.library, []);
  assert.equal(first.damaged, false);
});
test('partial library corruption keeps good entries and backs up the exact input', () => {
  const raw = JSON.stringify({ draft: 'x+2', library: [item, null, { tex: 42 }] });
  const storage = memory(raw);
  const session = openSession(() => storage);
  assert.equal(session.damaged, true);
  assert.deepEqual(session.state.library, [item]);
  assert.equal(session.state.draft, 'x+2');
  assert.equal(session.save(session.state), '');
  assert.equal(storage.getItem(backupKey), raw);
  assert.deepEqual(openSession(() => storage).state.library, [item]);
});
test('invalid JSON survives recovery and repeated saves', () => {
  const storage = memory('{invalid');
  const session = openSession(() => storage);
  assert.equal(session.save(session.state), '');
  assert.equal(session.save({ ...session.state, draft: 'next' }), '');
  assert.equal(storage.getItem(backupKey), '{invalid');
});
test('failed recovery never overwrites the original', () => {
  const storage = memory('{broken');
  storage.setItem = () => {
    throw Error('quota');
  };
  const session = openSession(() => storage);
  assert.match(session.save(session.state), /only in this tab/);
  assert.equal(storage.getItem(key), '{broken');
});
test('a previous recovery copy cannot be overwritten', () => {
  const storage = memory('new broken data');
  storage.setItem(backupKey, 'old backup');
  const session = openSession(() => storage);
  assert.match(session.save(session.state), /earlier recovery/);
  assert.equal(storage.getItem(key), 'new broken data');
  assert.equal(storage.getItem(backupKey), 'old backup');
});
test('corrupt draft, stars and history cannot crash the editor', () => {
  const { state, damaged } = readSnapshot(
    JSON.stringify({
      draft: 9,
      macroText: [],
      library: [item],
      history: [null, { tex: 'a' }, {}],
      stars: [42, 'x'],
      recent: {},
    }),
  );
  assert.ok(damaged);
  assert.deepEqual(state.history, [{ tex: 'a', macros: '' }]);
  assert.deepEqual(state.stars, ['x']);
  assert.equal(state.draft, '');
  assert.equal(state.macroText, '');
  assert.deepEqual(state.recent, []);
});
test('a stale tab cannot replace a newer snapshot', () => {
  const storage = memory();
  const a = openSession(() => storage),
    b = openSession(() => storage);
  assert.equal(a.save({ ...a.state, library: [item] }), '');
  assert.match(b.save(b.state), /Another tab/);
  assert.deepEqual(openSession(() => storage).state.library, [item]);
});
test('unavailable storage does not disable the editor or report a successful save', () => {
  const s = openSession(() => {
    throw Error('storage blocked');
  });
  assert.equal(s.state.draft, '');
  assert.match(s.save(s.state), /only in this tab/);
});
test('the latest 25 distinct drafts are retained with matching macros', () => {
  let history = [];
  for (let i = 0; i < 30; i++) history = remember(history, String(i), '');
  assert.equal(history.length, 25);
  assert.equal(history.at(-1).tex, '5');
  history = remember(history, '5', '');
  assert.equal(history[0].tex, '5');
  assert.equal(history.filter((e) => e.tex === '5').length, 1);
  history = remember(history, '5', '\\RR = R');
  assert.equal(history.filter((e) => e.tex === '5').length, 2);
  assert.equal(remember(history, '  ', ''), history);
});

test('opening a second tab does not normalize or rewrite a healthy older snapshot', () => {
  const raw = JSON.stringify({ library: [{ title: 'Old', tex: 'x' }], draft: 'a' });
  const storage = memory(raw);
  const a = openSession(() => storage),
    b = openSession(() => storage);
  assert.equal(a.save(a.state, 'a'), '');
  assert.equal(b.save(b.state, 'a'), '');
  assert.equal(storage.getItem(key), raw);
  assert.equal(b.save(b.state, 'b'), '');
  assert.equal(b.save(b.state, 'a'), '');
  assert.equal(JSON.parse(storage.getItem(key)).draft, 'a');
  assert.match(a.save(a.state, 'c'), /Another tab/);
});
