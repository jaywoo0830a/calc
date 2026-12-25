import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useFullscreenPortal } from '../lib/fullscreenPortal.js';
import { takeReview } from '../lib/problemJump.js';
import ViewerProblemsFab from '../components/ViewerProblemsFab.jsx';
import { Reader, Rail } from './Markers.jsx';
import { Choices, Detail, Feedback } from './Controls.jsx';
import Library from './Library.jsx';
import Review from './Review.jsx';
import { useExercises } from './useExercises.js';

function Capture({ draft, close, save, busy }) {
  const [text, label] = useState('');
  return (
    <section className="ex-review">
      <div className="ex-line">
        <h3>Problem · p. {draft.page}</h3>
        <button onClick={close}>Cancel</button>
      </div>
      {draft.preview && <img src={draft.preview} alt="Selected PDF region" />}
      <input
        aria-label="Problem name"
        placeholder="Optional question or title"
        maxLength={500}
        value={text}
        onChange={(e) => label(e.target.value)}
      />
      <Choices
        keys
        busy={busy}
        pick={(result) =>
          save({ ...draft, text: text.trim() || 'Selected region · p. ' + draft.page }, result, close)
        }
      />
    </section>
  );
}

export default function Workspace({
  children,
  zipId,
  fileName,
  selectedPath,
  pdfUrl,
  openProblem,
  requireClear,
  previewRef,
  jump,
  navigating,
}) {
  const store = useExercises(requireClear);
  const { show, items, write, loading, active } = store;
  const [panel, toggle] = useState(false);
  const [focus, highlight] = useState('');
  const [draft, area] = useState(null);
  const [review, run] = useState(null);
  const [visibility, setVisibility] = useState(() => {
    try {
      const mode = localStorage.getItem('practice-markers');
      return ['All', 'Mistakes', 'Hidden'].includes(mode) ? mode : 'All';
    } catch {
      return 'All';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('practice-markers', visibility);
    } catch {}
  }, [visibility]);
  const [filters, setFilters] = useState({});
  const [{ page, count }, setPage] = useState({ page: 1, count: 1 });
  const portal = useFullscreenPortal();
  const reader = useRef();
  const pending = useRef();
  const [captureError, warn] = useState('');
  useEffect(() => {
    if (captureError) {
      const t = setTimeout(() => warn(''), 4000);
      return () => clearTimeout(t);
    }
  }, [captureError]);
  const context = { archiveId: zipId, doc_path: selectedPath, page, count, pdf: !!pdfUrl, navigating };
  function inspect(id) {
    store.notify(null);
    show(id);
    toggle(true);
  }
  const visible = useMemo(
    () =>
      items.filter(
        (p) =>
          p.archiveId === zipId &&
          p.doc_path === selectedPath &&
          (review
            ? p.id === focus
            : visibility === 'All' || (visibility === 'Mistakes' && ['wrong', 'unsure'].includes(p.status))),
      ),
    [items, zipId, selectedPath, review, focus, visibility],
  );
  const capture = useCallback(
    (source, result, after) => {
      if (!selectedPath || !zipId || review) return;
      if (loading || store.busy) {
        warn('Please wait for the current request to finish, then select again.');
        return;
      }
      write(
        {
          ...source,
          archiveId: zipId,
          archiveName: fileName,
          doc_path: selectedPath,
          action: 'capture',
          saved: result === 'save',
          status: result === 'save' ? undefined : result,
        },
        (p) => {
          highlight(p.id);
          after?.();
        },
      );
    },
    [selectedPath, zipId, fileName, write, review, store.busy, loading],
  );
  useEffect(() => {
    function select({ detail: d }) {
      if (!d.root?.isConnected || draft) return;
      capture(
        { kind: d.ref ? 'markdown' : 'pdf', text: d.text, ref: d.ref, page: d.pageNumber, rects: d.rects },
        d.status,
      );
    }
    function togglePanel() {
      if (!review && !draft) {
        store.notify(null);
        show('');
        toggle((v) => !v);
      }
    }
    function escape(e) {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.range-select__bar')) {
        if (document.querySelector('.clear-gate')) return;
        if (draft) area(null);
        else if (active) show('');
        else toggle(false);
        reader.current?.setTool(null);
      }
    }
    window.addEventListener('problems:mark', select);
    window.addEventListener('practice:toggle', togglePanel);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('problems:mark', select);
      window.removeEventListener('practice:toggle', togglePanel);
      window.removeEventListener('keydown', escape);
    };
  }, [capture, draft, review, active, show]);
  useEffect(() => {
    area(null);
    highlight(jump?.id || '');
    window.dispatchEvent(new Event('practice:reset-selection'));
  }, [selectedPath, zipId, pdfUrl, jump]);
  function open(p) {
    show('');
    toggle(false);
    highlight(p.id);
    if (p.page && zipId === p.archiveId && selectedPath === p.doc_path && reader.current) {
      reader.current.setTool(null);
      reader.current.goToPage(p.page);
    } else openProblem(p);
  }
  useEffect(() => {
    if (panel || review || draft) window.dispatchEvent(new Event('practice:reset-selection'));
  }, [panel, review, draft]);
  function start(list) {
    if (!list.length) return;
    reader.current?.setTool(null);
    store.notify(null);
    run(list.map((p) => p.id));
    open(list[0]);
  }
  useEffect(() => {
    pending.current ??= takeReview();
    if (loading || !pending.current || store.error) return;
    const ids = pending.current;
    pending.current = null;
    const queue = ids.map((id) => items.find((p) => p.id === id)).filter(Boolean);
    if (queue.length) start(queue);
    else warn('The selected problems are no longer available.');
  }, [loading, items, store.error]);
  useEffect(() => {
    if (active && !review) {
      area(null);
      toggle(true);
    }
  }, [active, review]);
  useEffect(() => {
    if (!review) return;
    document.body.classList.add('ex-testing');
    return () => document.body.classList.remove('ex-testing');
  }, [review]);
  return (
    <Reader.Provider
      value={{ previewRef, reader, setPage, area, visible, focus, review, inspect, open, count, panel }}
    >
      {children}
      {portal &&
        createPortal(
          <div className="ex-ui">
            {!review && !draft && (
              <ViewerProblemsFab
                active={panel}
                pdfMode={!!pdfUrl}
                onToggle={() => {
                  store.notify(null);
                  show('');
                  toggle(!panel);
                }}
              />
            )}
            {pdfUrl && !panel && <Rail />}
            {panel && !review && !draft && (
              <aside className="ex-drawer" aria-label="Document problems">
                <header className="ex-line">
                  <h2>Problems</h2>
                  <button
                    aria-label="Close problems"
                    onClick={() => {
                      show('');
                      toggle(false);
                    }}
                  >
                    ×
                  </button>
                </header>
                <div className="ex-drawer-body" key={active?.id || 'list'}>
                  {active ? (
                    <Detail {...{ store, open, start }} />
                  ) : (
                    <Library
                      {...{ store, open, start, filters, setFilters, context, visibility, setVisibility }}
                    />
                  )}
                </div>
              </aside>
            )}
            {draft && <Capture draft={draft} close={() => area(null)} busy={store.busy} save={capture} />}
            {review && (
              <Review
                ids={review}
                {...{ store, open, context }}
                finish={() => {
                  store.notify(null);
                  run(null);
                  highlight('');
                }}
              />
            )}
            {captureError && (
              <div role="alert" className="ex-toast ex-error">
                {captureError}
              </div>
            )}
            {/* A failed background read should not cover the document. Keep write errors visible. */}
            {(!store.readFailed || panel || review || draft) && ((!review && !draft) || store.error) && (
              <Feedback store={store} />
            )}
          </div>,
          portal,
        )}
    </Reader.Provider>
  );
}
