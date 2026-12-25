import test from 'node:test';
import assert from 'node:assert/strict';
import { planRecordSync } from './pdfRecords.js';

test('identical records in a different order require no download', () => {
  const local = [
    { id: 'a', updatedAt: '01' },
    { id: 'b', updatedAt: '02' },
  ];
  assert.deepEqual(planRecordSync(local, { items: [...local].reverse() }), {
    keep: local,
    upload: [],
    refresh: false,
  });
});

test('remote changes and additions require a fresh document list', () => {
  const local = [{ id: 'a', updatedAt: '01' }];
  assert.equal(planRecordSync(local, { items: [{ id: 'a', updatedAt: '02' }] }).refresh, true);
  assert.equal(planRecordSync(local, { items: [...local, { id: 'b' }] }).refresh, true);
});

test('deleted annotations cannot be uploaded again from an old or unversioned snapshot', () => {
  const local = [{ id: 'a', updatedAt: '01' }, { id: 'b', updatedAt: '02' }, { id: 'c' }];
  const meta = { items: [], tombstones: local.map(({ id }) => ({ id, deletedAt: '02' })) };
  assert.deepEqual(planRecordSync(local, meta), { keep: [], upload: [], refresh: false });
});

test('only missing offline records newer than a deletion are candidates for upload', () => {
  const offline = { id: 'a', updatedAt: '03' };
  const existing = { id: 'b', updatedAt: '02' };
  const meta = { items: [existing], tombstones: [{ id: 'a', deletedAt: '01' }] };
  assert.deepEqual(planRecordSync([offline, existing], meta).upload, [offline]);
});

test('bookmark comparisons use creation time and page number', () => {
  const mark = { id: 'a', pageNumber: 2, createdAt: '03' };
  const meta = { items: [], tombstones: [{ id: 'a', deletedAt: '02' }] };
  assert.deepEqual(planRecordSync([mark], meta, 'createdAt').upload, [mark]);
  const moved = { items: [{ ...mark, pageNumber: 3 }] };
  assert.equal(planRecordSync([mark], moved, 'createdAt').refresh, true);
});
