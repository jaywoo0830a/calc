// The build replaces this identifier with a release-specific file manifest.
const { version, manifest } = __CALC_RELEASE__;
const prefix = 'calc-shell-';
const current = prefix + version;
const names = Object.keys(manifest);
const key = (path) => path + '?revision=' + encodeURIComponent(manifest[path]);

async function install() {
  const previous = (await caches.keys()).filter((name) => name.startsWith(prefix) && name !== current);
  const target = await caches.open(current);
  const source = previous.length ? await caches.open(previous.at(-1)) : null;
  // Keep the working release live until every file in the new build is available.
  const queue = names.slice();
  async function download() {
    while (queue.length) {
      const path = queue.shift();
      const id = key(path);
      const reused = await source?.match(id);
      const response =
        reused ||
        (await fetch(path, {
          priority: 'low',
          cache: path.startsWith('/assets/') || path.startsWith('/pdf-runtime/') ? 'default' : 'no-cache',
          integrity: 'sha256-' + manifest[path],
          redirect: 'error',
        }));
      if (!response.ok) throw Error('Could not install ' + path);
      await target.put(id, response);
    }
  }
  try {
    await Promise.all(Array.from({ length: 6 }, download));
  } catch (error) {
    queue.length = 0;
    await caches.delete(current);
    throw error;
  }
}
self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      const old = await caches.keys();
      await Promise.all(
        old
          .filter(
            (name) => name !== current && (name.startsWith(prefix) || /^calc-(static|runtime)-v\d+$/.test(name)),
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('message', (event) => {
  if (event.data !== 'apply-update') return;
  event.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (tabs.some((tab) => tab.id !== event.source?.id && tab.frameType === 'top-level')) {
        event.source?.postMessage('close-other-tabs');
        return;
      }
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || /^\/api(?:\/|$)/.test(url.pathname)) return;
  const page =
    req.mode === 'navigate' &&
    /^\/(?:viewer|concepts|problems|units|vocab|playground|(?:to-katex|relation)(?:\/tutorial(?:\/[^/]+)?)?)?\/?$/.test(
      url.pathname,
    );
  const path = page ? '/index.html' : url.pathname;
  if (!Object.hasOwn(manifest, path)) return;
  event.respondWith(
    (async () => {
      let cached;
      try {
        cached = await caches.match(key(path), { cacheName: current });
      } catch {}
      if (cached) return cached;
      const response = await fetch(path, { integrity: 'sha256-' + manifest[path] });
      if (response.ok) {
        try {
          await (await caches.open(current)).put(key(path), response.clone());
        } catch {}
      }
      return response;
    })(),
  );
});
