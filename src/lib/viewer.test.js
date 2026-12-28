import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { resolvePath, parseArchive, buildZipTree } from '../viewer/archive.js';
import { readDocument } from '../viewer/content.js';
import { setZipEntry, getZipEntry, deleteZipEntry, releaseImages, zipEntries } from './zipCache.js';
import { positionKey, readSession } from '../viewer/useReadingSession.js';

test('relative links and root paths stay within the ZIP', () => {
  assert.equal(resolvePath('unit/notes/', '../pic.svg'), 'unit/pic.svg');
  assert.equal(resolvePath('unit/', '/index.md'), 'index.md');
  assert.equal(resolvePath('unit/', '../.././notes.md'), 'notes.md');
});

test('file tree handles implied folders and names shared with object properties', () => {
  const zip = new JSZip().file('constructor/a.md', 'test', { createFolders: false });
  const folder = buildZipTree(zip).children.constructor;
  assert.equal(folder.isDir, true);
  assert.equal(folder.children['a.md'].file, zip.files['constructor/a.md']);
});

test('markdown, image aliases, math, code and PDF use one reader', async (t) => {
  const input = new JSZip()
    .file('pic.svg', '<svg/>')
    .file('notes/topic.md', '![Image](../pic.svg)\n\n$x^2$\n\n```js\nconst x = 1\n```')
    .file('file.pdf', '%PDF');
  const archive = await parseArchive(
    await input.generateAsync({ type: 'nodebuffer' }),
    'test.zip',
    () => true,
  );
  t.after(() => releaseImages(archive.blobs));
  const { html } = await readDocument(archive, 'notes/topic.md');
  assert.match(html, /class="katex"/);
  assert.match(html, /hljs language-js/);
  assert.ok(html.includes(archive.blobs['pic.svg']));
  assert.equal((await fetch(archive.blobs['pic.svg'])).headers.get('content-type'), 'image/svg+xml');
  assert.ok((await readDocument(archive, 'pic.svg')).html.includes(archive.blobs['pic.svg']));
  assert.equal(await (await readDocument(archive, 'file.pdf')).pdf.text(), '%PDF');
  await assert.rejects(readDocument(archive, 'missing.md'), /not found/);
});

test('a superseded archive is discarded before indexing', async () => {
  const input = await new JSZip().file('pic.svg', '<svg/>').generateAsync({ type: 'nodebuffer' });
  assert.equal(await parseArchive(input, 'old.zip', () => false), null);
});

test('cache eviction keeps active archive images and releases unused URLs', async (t) => {
  t.after(() => {
    for (const [id] of zipEntries()) deleteZipEntry(id);
  });
  const add = (id) => {
    const url = URL.createObjectURL(new Blob([id]));
    setZipEntry(id, { blobs: { pic: url, './pic': url } }, 'a');
    return url;
  };
  const current = add('a'),
    expired = add('b');
  add('c');
  add('d');
  assert.equal(zipEntries().length, 3);
  assert.equal(getZipEntry('b'), null);
  await assert.rejects(fetch(expired));
  assert.equal(await (await fetch(current)).text(), 'a');
  add('a');
  await assert.rejects(fetch(current));
});

test('session restoration distinguishes archives and tolerates corrupt storage', (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'sessionStorage', old);
    else delete globalThis.sessionStorage;
  });
  let value = 'bad JSON';
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: { getItem: () => value },
  });
  assert.deepEqual(readSession(), {});
  value = JSON.stringify({ zipId: 'z', selectedPath: 'intro.md', readability: 2 });
  assert.equal(readSession().readability, 2);
  assert.notEqual(positionKey('z', 'intro.md'), positionKey('other', 'intro.md'));
});

test('reader distinguishes inline and display equations without adding control text', async (t) => {
  const file = new JSZip().file('math.md', 'Before $x+1$ after\n\n$$\\frac{a}{b}$$\n\n`$skip$`');
  const archive = await parseArchive(await file.generateAsync({ type: 'nodebuffer' }), 'math.zip', () => true);
  t.after(() => releaseImages(archive.blobs));
  const { html } = await readDocument(archive, 'math.md');
  assert.match(html, /Before <span class="md-math">/);
  assert.match(html, /class="md-math md-math--display"/);
  assert.equal((html.match(/class="md-math__window"/g) || []).length, 2);
  assert.match(html, /<code>\$skip\$<\/code>/);
  assert.equal((html.match(/class="md-math__speak"/g) || []).length, 2);
  const buttons = html.match(/<button[^>]*>[\s\S]*?<\/button>/g);
  assert.equal(buttons.length, 4);
  for (const button of buttons) {
    assert.match(button, /aria-label="(?:Enlarge formula|Read formula in English)"/);
    assert.equal(button.replace(/<[^>]+>/g, ''), '');
  }
});
