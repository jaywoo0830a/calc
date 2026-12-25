import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { createVocabulary } from './vocabulary.js';

function library(t) {
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.exec(
    "CREATE TABLE knowledge_nodes(id TEXT PRIMARY KEY,label TEXT); INSERT INTO knowledge_nodes VALUES ('node','Motion')",
  );
  const store = createVocabulary(db);
  const add = (opts = {}) =>
    store.write({ action: 'save', word: 'Work', meaning: 'Energy transfer', topic: 'Physics', ...opts });
  return { db, add, ...store };
}
const source = { archiveId: 'a', filePath: 'book.pdf', pageNumber: 7, quote: 'work', sentence: 'Work is done.' };
const review = (c, id) => ({
  action: 'review',
  id: c.id,
  version: c.version,
  mode: 'Cloze',
  requestId: id,
  rating: 'Good',
  correct: true,
});
test('lookups count encounters, deduplicate sentences and distinguish archives', (t) => {
  const { lookup, snapshot, add, remove, db } = library(t);
  lookup({ word: 'Work', source });
  lookup({ word: ' work ', source });
  lookup({ word: 'work', source: { ...source, archiveId: 'b' } });
  const { words, sources } = snapshot();
  assert.equal(words[0].hits, 3);
  assert.equal(sources.length, 2);
  add({ source: sources[0].id, concept: 'node' });
  assert.equal(lookup({ word: 'work' })[0].meaning, 'Energy transfer');
  assert.throws(() => add({ word: 'power', source: sources[0].id }));
  db.exec('DELETE FROM knowledge_nodes');
  assert.equal(snapshot().senses[0].concept, null);
  assert.equal(remove({ type: 'source', id: sources[0].id }).senses[0].source, null);
  assert.throws(() => lookup({ word: 'test', source: { ...source, pageNumber: -1 } }));
  assert.equal(snapshot().words.length, 1);
});
test('FSRS belongs to a meaning, retries are idempotent, stale edits fail', (t) => {
  const { write, add, snapshot, remove } = library(t);
  add();
  const [first, other] = add({ meaning: 'Employment', topic: 'General' }).senses;
  const event = review(first, 'one');
  const { card } = write(event);
  assert.equal(card.reps, 1);
  assert.ok(card.due > Date.now());
  write(event);
  assert.throws(
    () => write(review(first, 'conflict')),
    (e) => e.status === 409,
  );
  assert.throws(
    () => add({ ...first, meaning: 'Changed' }),
    (e) => e.status === 409,
  );
  assert.equal(snapshot().reviews.length, 1);
  assert.equal(snapshot().senses[1].reps, 0);
  const second = write({ ...review(card, 'two'), rating: 'Again', correct: false });
  assert.equal(second.card.misses, 1);
  const changed = add({ ...second.card, meaning: 'Mechanical energy transfer' }).senses[0];
  assert.equal(changed.reps, 2);
  const result = write({ action: 'move', id: other.id, version: other.version, direction: 'up' });
  assert.equal(result.senses[0].id, other.id);
  assert.equal(remove({ type: 'sense', ...result.senses[1] }).reviews.length, 0);
  assert.throws(
    () => write(event),
    (e) => e.status === 404,
  );
});
test('atomic imports, duplicate protection and scoped deletion', (t) => {
  const { write, add, remove, snapshot, lookup } = library(t);
  const row = { word: 'work', meaning: 'task' };
  assert.throws(() => write({ action: 'import', rows: [row, { word: ' ' }] }));
  assert.equal(snapshot().words.length, 0);
  assert.equal(write({ action: 'import', rows: [row, row, { word: 'other' }] }).imported, 1);
  assert.throws(
    () => add({ ...row, topic: '' }),
    (e) => e.status === 409,
  );
  lookup({ word: 'work', source });
  write(review(snapshot().senses[0], 'one'));
  assert.throws(() => remove({ type: 'invalid' }));
  const rest = remove({ type: 'word', word: 'work' });
  assert.equal(rest.words.length, 1);
  assert.equal(rest.sources.length + rest.senses.length + rest.reviews.length, 0);
  assert.equal(remove({ type: 'all' }).concepts.length, 1);
  assert.equal(snapshot().words.length, 0);
});
