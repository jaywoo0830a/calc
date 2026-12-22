// Resolve any old development worker before importing the React module graph.
// A stale cached dependency can otherwise prevent this entry point from running.
async function start() {
  if ('serviceWorker' in navigator) {
    const workers = navigator.serviceWorker;
    try {
      if (import.meta.env.DEV) {
        const registration = await workers.getRegistration('/');
        const script = new URL('/sw.js', location.origin).href;
        if (registration?.active?.scriptURL === script) {
          const controlled = workers.controller?.scriptURL === script;
          const removed = await registration.unregister();
          // Unregistering leaves the current document under the old worker.
          if (controlled && removed) {
            location.reload();
            return;
          }
        }
      } else {
        workers.register('/sw.js').catch(error => console.warn('Offline support unavailable', error));
      }
    } catch (error) {
      console.warn('Service worker unavailable', error);
    }
  }
  await import('./mount.jsx');
}

start().catch(error => {
  console.error('Calc failed to start', error);
  const root = document.getElementById('root');
  root.textContent = 'Calc could not load. ';
  const retry = document.createElement('button');
  retry.textContent = 'Reload';
  retry.onclick = () => location.reload();
  root.append(retry);
});
