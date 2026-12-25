import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { createExercises } from './exercises.js';
import { createKnowledge } from './knowledge.js';

const base = {
  action: 'capture',
  archiveId: 'ZIP-1',
  doc_path: 'book.md',
  kind: 'markdown',
  ref: JSON.stringify({ start: 15, end: 20 }),
  text: 'Solve',
  status: 'wrong',
};
const pdf = { ...base, kind: 'pdf', page: 1, doc_path: 'book.pdf', rects: [{ x: 0.2, y: 0.1, w: 0.4, h: 0.2 }] };
const databases = [];
afterEach(() => {
  while (databases.length) databases.pop().close();
});
function fixture() {
  const db = new Database(':memory:');
  databases.push(db);
  const { write, list, remove } = createExercises(db);
  let seq = 0;
  const send = (input, t = seq) =>
    write({ requestId: String(++seq), ...input }, new Date(Date.UTC(2026, 0, 1, 12, t)));
  const change = (p, action, extra = {}, time) =>
    send({ action, id: p.id, revision: p.revision, attemptId: p.history.at(-1)?.id, ...extra }, time);
  return { db, send, list, remove, change };
}
test('archive, document, page and location distinguish identical questions', () => {
  const { send, list } = fixture();
  for (const input of [
    base,
    { ...base, archiveId: 'ZIP-2' },
    { ...base, doc_path: 'other.md' },
    { ...base, ref: '{"start":30,"end":35}' },
    pdf,
    { ...pdf, page: 2 },
    { ...pdf, rects: [{ ...pdf.rects[0], y: 0.5 }] },
  ])
    send(input);
  assert.equal(list().length, 7);
  const existing = send({ ...base, status: 'correct' });
  assert.equal(existing.existing, true);
  assert.equal(existing.history.length, 1);
  assert.equal(existing.status, 'wrong');
});
test('repeated wrong answers count and stale or repeated requests cannot add another attempt', () => {
  const { send, change, list } = fixture();
  const one = send(base);
  const two = change(one, 'attempt', { status: 'wrong', seconds: 41, reason: 'Calculation', requestId: 'retry' });
  const duplicate = change(one, 'attempt', { status: 'wrong', requestId: 'retry' });
  assert.deepEqual(duplicate, two);
  assert.throws(
    () => change(one, 'attempt', { status: 'correct' }),
    (e) => e.status === 409,
  );
  assert.equal(list()[0].history.filter((a) => a.status === 'wrong').length, 2);
  assert.equal(two.history[1].seconds, 41);
  assert.equal(two.history[1].reason, 'Calculation');
});
test('correction preserves time and rebuilds FSRS from the corrected history', () => {
  const { send, change } = fixture();
  const one = send(base, 0);
  const two = change(one, 'attempt', { status: 'correct' }, 10);
  const corrected = change(
    two,
    'edit',
    { attemptId: one.history[0].id, status: 'correct', rating: 'Easy', note: 'Fixed' },
    30,
  );
  const other = fixture();
  const expected = other.change(
    other.send({ ...base, status: 'correct', rating: 'Easy' }, 0),
    'attempt',
    { status: 'correct' },
    10,
  );
  assert.equal(corrected.due, expected.due);
  assert.equal(corrected.history[0].at, one.history[0].at);
  assert.equal(corrected.history.length, 2);
  assert.equal(corrected.history[0].note, 'Fixed');
  assert.equal(corrected.status, 'correct');
});
test('bookmark never changes scheduling, undo restores previous due date and latest result', () => {
  const { send, change } = fixture();
  const empty = send({ ...base, saved: true, status: undefined });
  assert.equal(empty.due, null);
  assert.equal(empty.history.length, 0);
  const unsure = change(empty, 'attempt', { status: 'unsure' });
  assert.equal(unsure.history[0].rating, 'Hard');
  const saved = change(unsure, 'save', { saved: false });
  assert.equal(saved.due, unsure.due);
  const right = change(saved, 'attempt', { status: 'correct' });
  assert.throws(() => change(right, 'undo', { attemptId: unsure.history[0].id }));
  const undo = change(right, 'undo');
  assert.equal(undo.status, 'unsure');
  assert.equal(undo.due, unsure.due);
  const last = change(undo, 'undo');
  assert.equal(last.due, null);
  assert.equal(last.status, 'untried');
});
test('invalid area, selection and result are rolled back', () => {
  const { send, list } = fixture();
  for (const invalid of [
    { ...pdf, rects: [] },
    { ...pdf, page: 0 },
    { ...pdf, rects: [{ x: 0.8, w: 0.4, y: 0.1, h: 0.1 }] },
    { ...base, ref: '{}' },
    { ...base, status: 'invalid' },
    { ...base, seconds: -1 },
    { ...base, reason: 'typo' },
  ])
    assert.throws(() => send(invalid));
  assert.deepEqual(list(), []);
});
test('deleting an area removes only its attempts and links', () => {
  const { db, send, remove } = fixture();
  const k = createKnowledge(db);
  const subject = 'n:' + k.write('concept', { label: 'Physics' }).id;
  const p = send({ ...pdf, kind: 'area', preview: 'data:image/jpeg;base64,QQ==' });
  k.write('attach', { problem: p.id, subject });
  remove(p.id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM exercise_attempts').get().n, 0);
  assert.equal(k.snapshot().attachments.length, 0);
  assert.equal(k.snapshot().nodes.length, 1);
});
