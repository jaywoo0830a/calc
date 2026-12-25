import { Component, useEffect, useRef, useSyncExternalStore } from 'react';
import { snapshot, subscribe, options, install, apply, check } from './state.js';
export const useApp = () => useSyncExternalStore(subscribe, snapshot);
export function AppIndicator() {
  const { online, update } = useApp();
  return !online || update ? (
    <span className="pwa-dot" aria-label={update ? 'Update available' : 'Offline'} role="img" />
  ) : null;
}
export function AppOptions({ close }) {
  const { online, update } = useApp();
  return (
    <button
      type="button"
      role="menuitem"
      className="app-nav__more-item pwa-item"
      onClick={() => {
        close();
        options(true);
      }}
    >
      {update ? 'Update available' : online ? 'App & offline' : 'Offline mode'}
    </button>
  );
}
export function AppStatus() {
  const { online, open, cache, installed, prompt, update, applying, checking, note } = useApp();
  const ref = useRef();
  useEffect(() => {
    if (open) ref.current.showModal();
  }, [open]);
  return (
    <dialog
      className="pwa-dialog"
      aria-labelledby="pwa-heading"
      ref={ref}
      onClose={() => {
        options(false);
        document.querySelector('.app-nav__more')?.focus();
      }}
    >
      <header>
        <h2 id="pwa-heading">Calc</h2>
        <button onClick={() => ref.current.close()}>Close</button>
      </header>
      <section>
        <h3>{installed ? 'Installed' : 'Install Calc'}</h3>
        {!installed &&
          (prompt ? (
            <button onClick={install}>Install app</button>
          ) : (
            <p>
              {document.documentElement.classList.contains('is-ios')
                ? 'In Safari, tap Share, then Add to Home Screen.'
                : 'Choose Install app or Add to Home Screen in your browser menu, if available.'}
            </p>
          ))}
      </section>
      <section>
        <h3>
          {online ? 'Online' : 'Offline'} · {cache}
        </h3>
        <p>
          Once ready, you can calculate, edit formulas and read local ZIP files offline. Server archives, Problems and Concepts need a connection. Enable offline review in Vocabulary to study saved meanings.
        </p>
      </section>
      {update ? (
        <>
          <p>Save your work first. Updating reloads this window.</p>
          <button disabled={applying} onClick={apply}>
            Update and reload
          </button>
        </>
      ) : (
        import.meta.env.PROD &&
        'serviceWorker' in navigator && (
          <button disabled={checking || !online} onClick={() => check()}>
            {checking ? 'Downloading…' : 'Check for updates'}
          </button>
        )
      )}
      <p role="status">{note}</p>
    </dialog>
  );
}
export class RouteBoundary extends Component {
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state?.failed ? (
      <main className="pwa-loading">
        <p>This page could not load. Check your connection and try again.</p>
        <button onClick={() => location.reload()}>Reload</button> <a href="/">Calculator</a>
      </main>
    ) : (
      this.props.children
    );
  }
}
