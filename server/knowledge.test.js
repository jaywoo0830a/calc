import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const directory = mkdtempSync(join(tmpdir(), 'knowledge-test-'));
process.env.DATA_DIR = directory;
after(() => rmSync(directory, { recursive: true, force: true }));
const { knowledge, problems } = await import('./db.js');
const { write, snapshot } = knowledge;
test('notes, document anchors, collections and stale edits', () => {
  const [note] = write('concept', {
    label: '  Limit ',
    tags: ['Math', 'Math', 'Analysis'],
    filePath: 'a.md',
    quote: 'example',
    ref: 'offset',
  }).nodes;
  assert.deepEqual(note.tags, ['Math', 'Analysis']);
  assert.equal(note.label, 'Limit');
  const changed = write('concept', { ...note, summary: 'test' }).nodes[0];
  assert.equal(changed.ref, 'offset');
  assert.throws(() => write('concept', note), /changed/);
  assert.throws(() => write('concept', { label: ' ' }));
});
test('creating a connected note is atomic and links reject duplicates', () => {
  const before = snapshot().nodes.length;
  assert.throws(() => write('concept', { label: 'Partial', connectFrom: 'missing', relation: 'requires' }));
  assert.equal(snapshot().nodes.length, before);
  const source = write('concept', { label: 'A' }).id;
  const target = write('concept', { label: 'B', connectFrom: source, relation: 'contrasts with' }).id;
  assert.throws(() => write('link', { source, target: source, relation: 'is' }));
  assert.throws(() => write('link', { source: target, target: source, relation: 'Contrasts With' }));
  write('link', { source, target, relation: 'needs' });
  write('link', { source: target, target: source, relation: 'needs' });
  assert.equal(snapshot().edges.length, 3);
});
test('FSRS persists separately for relationships and concepts, rejects repeat submissions, cleans up dependencies', () => {
  const { source, id, target } = snapshot().edges[0];
  const problem = problems.write({
    action: 'capture',
    requestId: 'test',
    archiveId: 'a',
    doc_path: 'a.md',
    kind: 'markdown',
    text: 'question',
    ref: '{"start":0,"end":8}',
    saved: true,
  }).id;
  const subject = 'e:' + id;
  write('attach', { subject, problem });
  const input = { subject, rating: 'Again', confidence: 'Certain', reps: 0 };
  const now = new Date('2026-01-01T00:00Z');
  const first = write('review', input, now);
  assert.ok(Date.parse(first.cards[0].due) > +now);
  assert.throws(() => write('review', input, now), /already/);
  write('review', { ...input, rating: 'Good', reps: 1 }, new Date(first.cards[0].due));
  const result = write('review', { subject: 'n:' + source, rating: 'Easy', reps: 0 }, now);
  assert.equal(result.cards.length, 2);
  assert.equal(result.history.length, 3);
  assert.equal(result.cards.find((c) => c.subject === subject).reps, 2);
  const remaining = write('remove-concept', { id: source });
  for (const key of ['attachments', 'history', 'cards', 'edges']) assert.deepEqual(remaining[key], []);
  assert.ok(remaining.nodes.some((n) => n.id === target));
  assert.equal(problems.list()[0].id, problem);
});
test('new note from an error is atomic and PDF capture only returns its id', () => {
  const before = snapshot().nodes.length;
  assert.throws(() => write('concept', { label: 'Broken', problem: 'missing' }));
  assert.equal(snapshot().nodes.length, before);
  const problem = problems.list()[0].id;
  const linked = write('concept', { label: 'Review', problem });
  assert.deepEqual(linked.attachments, [{ subject: 'n:' + linked.id, problem }]);
  const result = write('capture', { label: 'Source', archiveId: 'zip', filePath: 'p.pdf', pageNumber: 12 });
  assert.deepEqual(Object.keys(result), ['id']);
  const n = snapshot().nodes.find((n) => n.id === result.id);
  assert.equal(n.archiveId, 'zip');
  assert.equal(n.pageNumber, 12);
});
