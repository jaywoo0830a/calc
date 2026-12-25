import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../pwa/worker.js', import.meta.url), 'utf8');
const origin = 'https://calc.example';

function worker({ fail = false, tabs = [] } = {}) {
  const handlers = {};
  const saved = new Map([
    ['another-app', new Map()],
    ['calc-runtime-v3', new Map()],
    ['calc-shell-old', new Map([['/index.html?revision=abc', { ok: true }]])],
  ]);
  const downloads = [];
  const messages = [];
  const caches = {
    keys: async () => [...saved.keys()],
    delete: async (name) => saved.delete(name),
    async open(name) {
      if (!saved.has(name)) saved.set(name, new Map());
      const data = saved.get(name);
      return { match: async (key) => data.get(key), put: async (key, value) => data.set(key, value) };
    },
    match: async (key, { cacheName }) => saved.get(cacheName)?.get(key),
  };
  const self = {
    location: { origin },
    addEventListener: (type, fn) => (handlers[type] = fn),
    clients: { claim: () => messages.push('claimed'), matchAll: async () => tabs },
    skipWaiting: () => messages.push('activate'),
  };
  runInNewContext(source, {
    self,
    URL,
    caches,
    __CALC_RELEASE__: { version: 'new', manifest: { '/index.html': 'abc', '/app.js': 'xyz' } },
    fetch: async (path, options) => {
      downloads.push([path, options.integrity]);
      return { ok: !fail, path };
    },
  });
  function dispatch(type, event = {}) {
    let result;
    const accept = (promise) => (result = promise);
    handlers[type]({ waitUntil: accept, respondWith: accept, ...event });
    return result;
  }
  function request(path, options) {
    return dispatch('fetch', {
      request: {
        url: new URL(path, origin).href,
        mode: 'navigate',
        method: 'GET',
        headers: new Headers(),
        ...options,
      },
    });
  }
  return { saved, messages, downloads, dispatch, request };
}

test('a failed offline installation removes only the incomplete release', async () => {
  const { dispatch, saved } = worker({ fail: true });
  await assert.rejects(dispatch('install'), /Could not install/);
  assert.deepEqual([...saved.keys()], ['another-app', 'calc-runtime-v3', 'calc-shell-old']);
});

test('reuse verified assets and wait for activation before cleaning Calc caches', async () => {
  const { dispatch, saved, downloads, messages } = worker();
  await dispatch('install');
  assert.deepEqual(downloads, [['/app.js', 'sha256-xyz']]);
  assert.ok(saved.has('calc-shell-old'));
  assert.deepEqual(messages, []);
  await dispatch('activate');
  assert.deepEqual([...saved.keys()], ['another-app', 'calc-shell-new']);
  assert.deepEqual(messages, ['claimed']);
});

test('serve known routes and assets only, leaving records and range requests to the network', async () => {
  const { dispatch, request, downloads } = worker();
  await dispatch('install');
  for (const path of [
    '/',
    '/relation/tutorial',
    '/relation/tutorial/graph',
    '/to-katex/tutorial',
    '/viewer?doc=1',
  ]) {
    assert.ok((await request(path)).ok);
  }
  assert.equal((await request('/app.js', { mode: 'cors' })).path, '/app.js');
  assert.equal(downloads.length, 1);
  for (const path of ['/api/archives', '/api/problems', '/other', 'https://other.example/viewer']) {
    assert.equal(request(path), undefined);
  }
  assert.equal(request('/viewer', { method: 'POST' }), undefined);
  assert.equal(request('/app.js', { headers: new Headers({ range: 'bytes=0-8' }) }), undefined);
});

test('defer a requested update until other windows close', async () => {
  const tabs = [{ id: 'second', frameType: 'top-level' }];
  const { dispatch, messages } = worker({ tabs });
  const event = { data: 'apply-update', source: { id: 'first', postMessage: (m) => messages.push(m) } };
  await dispatch('message', event);
  assert.deepEqual(messages, ['close-other-tabs']);
  tabs.pop();
  await dispatch('message', event);
  assert.deepEqual(messages, ['close-other-tabs', 'activate']);
});
