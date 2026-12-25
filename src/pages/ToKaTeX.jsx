import 'katex/dist/katex.min.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useOutlet } from 'react-router-dom';
import AppLayout from '../components/AppLayout.jsx';
import { Source } from '../components/tex/Editors.jsx';
import { Symbols, Builder, Export, Library } from '../components/tex/Panels.jsx';
import { diagnose, readMacros } from '../lib/texTools.js';
import { openSession, remember } from '../lib/texStorage.js';

const panels = { Symbols, Builder, Export, Library };

export default function ToKaTeX() {
  const outlet = useOutlet();
  const [session] = useState(() => openSession());
  const [store, setStore] = useState(session.state);
  const [tex, setTex] = useState(store.draft);
  const [display, setDisplay] = useState(true);
  const [tab, setTab] = useState('Symbols');
  const [message, setMessage] = useState('');
  const [storageError, setStorageError] = useState('');
  const [last, setLast] = useState('');
  const source = useRef(null),
    timer = useRef(null);
  const patch = (values) => setStore((s) => ({ ...s, ...values }));
  const libraryRef = useRef(store.library);
  libraryRef.current = store.library;
  function importItems(items) {
    const current = libraryRef.current;
    if (items.length + current.length > 500) throw Error('The library holds 500 formulas.');
    libraryRef.current = [...items, ...current];
    patch({ library: libraryRef.current });
  }
  function notify(text) {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(''), 4500);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  const previousDraft = useRef({ tex, macros: store.macroText });
  useEffect(() => {
    setStorageError(session.save(store, tex));
  }, [session, store, tex]);
  useEffect(() => {
    // A read-only tab must never create a new history entry on a timer.
    if (previousDraft.current.tex === tex && previousDraft.current.macros === store.macroText) return;
    previousDraft.current = { tex, macros: store.macroText };
    if (!tex.trim() || tex.length > 20000) return;
    const id = setTimeout(
      () => setStore((s) => ({ ...s, history: remember(s.history, tex, s.macroText) })),
      1200,
    );
    return () => clearTimeout(id);
  }, [tex, store.macroText]);
  function replace(text) {
    setStore((s) => ({ ...s, history: remember(s.history, tex, store.macroText) }));
    setTex(text);
  }
  const result = useMemo(() => {
    try {
      const macros = readMacros(store.macroText);
      return { ...diagnose(tex, display, macros), macros };
    } catch (e) {
      return { macroError: e.message, macros: {} };
    }
  }, [tex, display, store.macroText]);
  useEffect(() => {
    if (result.html) setLast(result.html);
  }, [result]);
  const insert = useCallback((cmd) => source.current?.insert(cmd), []);
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      notify('Copied.');
    } catch {
      notify('Clipboard unavailable. Select the text and copy manually.');
    }
  }
  if (outlet) return outlet;
  const valid = !!result.html && !!tex.trim();
  const Panel = panels[tab];
  return (
    <AppLayout className="to-katex">
      <div className="tex-wrap">
        <header className="tex-row tex-heading">
          <h1>KaTeX Playground</h1>
          <Link to="/to-katex/tutorial">Tutorial</Link>
          <a href="https://katex.org/docs/supported.html" target="_blank" rel="noreferrer">
            KaTeX docs ↗
          </a>
        </header>
        <div className="tex-desk">
          <div className="tex-workspace">
            <section>
              <div className="tex-row tex-panel-head">
                <h2>LaTeX source</h2>
                <small className={valid ? 'tex-valid' : ''} role="status">
                  {valid ? '✓ Valid KaTeX' : tex.trim() ? 'Check source' : 'Ready'}
                </small>
              </div>
              <Source value={tex} editor={source} onChange={setTex} error={result} />
              <small>Type \ for commands. Tab accepts a suggestion or selects the next field.</small>
            </section>
            <section>
              <div className="tex-row tex-panel-head">
                <h2>{tex.trim() && !result.html && last ? 'Last valid preview' : 'KaTeX preview'}</h2>
                <button title="Switch between display and inline math" onClick={() => setDisplay(!display)}>
                  {display ? 'Display' : 'Inline'} mode
                </button>
              </div>
              {!tex.trim() ? (
                <p className="tex-empty">Enter a formula or choose a symbol below.</p>
              ) : (
                <div className="tex-preview" dangerouslySetInnerHTML={{ __html: result.html || last }} />
              )}
            </section>
          </div>
          {result.message && (
            <div className="tex-error" role="alert">
              <button
                onClick={() => {
                  source.current?.locate(result.pos);
                }}
              >
                Line {result.line}, column {result.column}
              </button>{' '}
              {result.message} {result.hint}
              {result.fix != null && (
                <div>
                  <code>{result.fix}</code> <button onClick={() => replace(result.fix)}>Apply fix</button>
                </div>
              )}
            </div>
          )}
          {result.macroError && (
            <p role="alert">
              {result.macroError} <button onClick={() => setTab('Library')}>Edit macros</button>
            </p>
          )}
          <div className="tex-row tex-actions">
            <button className="primary" disabled={!tex} onClick={() => copy(tex)}>
              Copy LaTeX
            </button>
            <button disabled={!tex} onClick={() => copy('$' + tex + '$')}>
              Copy $…$
            </button>
            <button disabled={!tex} onClick={() => copy('$$' + tex + '$$')}>
              Copy $$…$$
            </button>
            <button onClick={() => setTab('Library')}>Save &amp; history</button>
          </div>
          {storageError && <span role="alert">{storageError}</span>}
          {session.damaged && (
            <span role="alert">
              Some stored entries could not be read. The original data has been preserved. Export the
              recovered formulas from Library.
            </span>
          )}
        </div>
        {message && (
          <div role="status" className="tex-notice">
            {message}
          </div>
        )}
        <section className="tex-tools">
          <nav className="tex-row" aria-label="Formula tools">
            {Object.keys(panels).map((name) => (
              <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                {name}
              </button>
            ))}
          </nav>
          <Panel
            {...{
              tex,
              display,
              store,
              patch,
              importItems,
              insert,
              notify,
              valid,
              macros: result.macros,
              replace,
            }}
          />
        </section>
      </div>
    </AppLayout>
  );
}
