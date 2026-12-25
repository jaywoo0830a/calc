const listeners = new Set();
let state = {
  online: navigator.onLine,
  installed: matchMedia('(display-mode: standalone)').matches || !!navigator.standalone,
  cache: import.meta.env.DEV ? 'Development mode' : 'Offline storage unavailable',
  note: '',
};
export const snapshot = () => state;
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
export const options = (open) => set({ open });
let registration,
  workers,
  timer,
  lastCheck = 0;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  set({ prompt: event });
});
window.addEventListener('appinstalled', () => set({ installed: true, prompt: null }));
window.addEventListener('offline', () => set({ online: false }));
window.addEventListener('online', () => {
  set({ online: true });
  resume();
});
document.addEventListener('visibilitychange', resume);
function resume() {
  if (!document.hidden && navigator.onLine && registration && Date.now() - lastCheck > 3600000) check(false);
}
export async function install() {
  const prompt = state.prompt;
  if (!prompt) return;
  set({ prompt: null });
  try {
    await prompt.prompt();
    await prompt.userChoice;
  } catch {
    set({ note: 'Install from your browser menu.' });
  }
}
let observed;
function watch() {
  const worker = registration.installing;
  if (!worker || observed === worker) return;
  observed = worker;
  set({ note: '', checking: true });
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed') {
      set({ checking: false, update: !!workers.controller });
    } else if (worker.state === 'activated') {
      set({ cache: 'Ready offline', checking: false, update: false });
    } else if (worker.state === 'redundant' && !registration.installing) {
      set({
        checking: false,
        cache: registration.active ? state.cache : 'Setup incomplete',
        note: 'Download failed. Check your connection and free space, then try again.',
      });
    }
  });
}
export async function registerApp(service) {
  workers = service;
  workers.addEventListener('controllerchange', () => {
    if (state.applying) location.reload();
    else set({ update: false });
  });
  workers.addEventListener('message', (e) => {
    if (e.data === 'close-other-tabs' && state.applying) {
      clearTimeout(timer);
      set({ applying: false, note: 'Close other Calc tabs and windows, then try again.' });
    }
  });
  await check(false);
}
export async function check(manual = true) {
  if (!workers || state.checking) return;
  lastCheck = Date.now();
  set({ checking: true, note: '' });
  try {
    if (!registration || (!registration.active && !registration.installing && !registration.waiting)) {
      set({ cache: 'Preparing offline files…' });
      registration = await workers.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      registration.addEventListener('updatefound', watch);
      workers.ready.then(() => set({ cache: 'Ready offline' }));
      if (registration.installing) watch();
    } else await registration.update();
    if (!registration.installing)
      set({
        checking: false,
        update: !!registration.waiting,
        note: manual && !registration.waiting ? 'Up to date.' : '',
      });
  } catch {
    set({
      checking: false,
      cache: registration?.active ? state.cache : 'Setup incomplete',
      note: 'Could not check for updates. Try again when connected.',
    });
  }
}
export function apply() {
  if (!registration?.waiting) return;
  set({ applying: true, note: '' });
  timer = setTimeout(() => set({ applying: false, note: 'Update timed out. Reopen Calc to try again.' }), 15000);
  registration.waiting.postMessage('apply-update');
}
