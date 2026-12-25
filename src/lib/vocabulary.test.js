import test from 'node:test';
import assert from 'node:assert/strict';
import { days, indexLibrary, mask, matches, question } from '../vocab/model.js';
import { csv, parseRows, exportRows } from '../vocab/transfer.js';

test('cloze masks repeated whole words and literal punctuation, skipping unsafe prompts', () => {
  assert.equal(mask('Work works. WORK!', 'work'), '_____ works. _____!');
  assert.equal(mask('C++ code', 'c++'), '_____ code');
  const c = {
    word: 'charge',
    meaning: 'An electric charge',
    context: { sentence: 'Measure the charge.' },
    example: 'An amount.',
  };
  assert.equal(question(c, 'Cloze').prompt, 'Measure the _____.');
  assert.equal(question(c, 'Word').prompt, 'An electric _____');
  assert.equal(question(c, 'Meaning').answer, c.meaning);
  assert.equal(question(c, 'Context').prompt, c.context.sentence);
  assert.equal(question({ ...c, context: null }, 'Cloze'), null);
});
const data = {
  words: [{ word: 'work' }, { word: 'other' }],
  sources: [{ id: 'a', word: 'work', sentence: 'Find the work.', filePath: 'Notes.md' }],
  senses: [
    { id: '1', word: 'work', meaning: 'A "job", or task', source: 'a', reps: 1, due: 5, rating: 'Again' },
    { id: '2', word: 'work', meaning: 'Energy', reps: 0 },
  ],
};
test('inbox, due, pending, difficult and search operate on separate senses', () => {
  const m = indexLibrary(data, 10);
  assert.equal(m.due.length, 1);
  assert.equal(m.fresh.length, 1);
  assert.equal(m.difficult.length, 1);
  assert.equal(m.inbox.length, 1);
  assert.equal(indexLibrary(data, 10, [{ id: '1' }]).due.length, 0);
  assert.ok(matches(m.words.get('work'), 'notes.md'));
  assert.ok(matches(m.words.get('work'), 'energy'));
  assert.equal(days([{ reviewed: 10 }], 10).at(-1).count, 1);
});
test('CSV and JSON keep quoted text, examples and words awaiting a meaning', () => {
  const rows = exportRows(data);
  assert.deepEqual(parseRows(csv(rows)), rows);
  assert.equal(rows[0].example, 'Find the work.');
  assert.deepEqual(parseRows(JSON.stringify(rows), true), rows);
  assert.throws(() => parseRows('word,meaning\nword,"bad'));
  assert.match(csv([{ word: '=1+1' }]), /"'=1\+1"/);
});
