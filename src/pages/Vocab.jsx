import { useEffect, useMemo, useState, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout.jsx';
import ClearGate from '../components/ClearGate.jsx';
import { useClearGate } from '../hooks/useClearGate.js';
import useLibrary from '../vocab/useLibrary.js';
import { indexLibrary } from '../vocab/model.js';
import { Today, Insights, Manage } from '../vocab/Overview.jsx';
import Library from '../vocab/Library.jsx';
import { Setup, Session } from '../vocab/Review.jsx';

export default function Vocab() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (location.state?.word) navigate('/vocab', { replace: true, state: null });
  }, [location.state, navigate]);
  const store = useLibrary();
  const { data, offline, pinned, pending, error, busy, refresh, notice } = store;
  const [tab, setTab] = useState(location.state?.word ? 'Library' : 'Today');
  const [selected, select] = useState(location.state?.word || '');
  const [filter, scope] = useState('All');
  const [draft, edit] = useState(null);
  const [session, setSession] = useState(null);
  const [now, tick] = useState(Date.now);
  const { requireClear, gateProps } = useClearGate();
  const body = useRef();
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [tab, session, draft, selected]);
  const index = useMemo(() => data && indexLibrary(data, now, pending), [data, now, pending]);
  function go(t) {
    if (draft && !confirm('Discard the unfinished meaning?')) return false;
    setSession(null);
    setTab(t);
    edit(null);
    store.fail('');
    store.notify('');
    return true;
  }
  function open(w, f = 'All') {
    if (go('Library')) {
      select(w);
      scope(f);
    }
  }
  function start(list, mode, shuffle = false) {
    if (shuffle) {
      list = [...list];
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
    }
    setSession({ list: list.slice(0, 10), mode });
    setTab('Review');
  }
  function remove(message, b) {
    if (!confirm(message)) return;
    requireClear(message, async () => {
      if ((await store.save(b, true)) && ['all', 'word'].includes(b.type)) select('');
    });
  }
  return (
    <AppLayout className="lex">
      {!session && (
        <>
          <header className="lex-heading">
            <h1>Vocabulary</h1>
            <div className="lex-row">
              <button onClick={() => go('Manage')} aria-pressed={tab === 'Manage'}>
                Manage
              </button>
              <button
                className="lex-primary"
                disabled={!data || offline || busy}
                onClick={() => {
                  if (go('Library')) {
                    select('');
                    scope('All');
                    edit({});
                  }
                }}
              >
                + Add word
              </button>
            </div>
          </header>
          <nav aria-label="Vocabulary">
            {['Today', 'Library', 'Review', 'Insights'].map((t) => (
              <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>
                {t}
              </button>
            ))}
          </nav>
        </>
      )}
      {(error || offline || pending.length > 0 || notice) && (
        <div role="status" className="lex-status">
          <span>
            {error ||
              notice ||
              (offline
                ? pinned
                  ? 'Offline copy · Review only'
                  : 'Connection required. Enable offline review in Manage while connected.'
                : '')}{' '}
            {pending.length > 0 &&
              pending.length + (pending.length === 1 ? ' pending rating' : ' pending ratings')}
          </span>
          {(error || offline || pending.length > 0) && (
            <button disabled={busy} onClick={refresh}>
              Refresh
            </button>
          )}
        </div>
      )}
      <div ref={body} className={'lex-body' + (tab === 'Library' ? ' lex-body--library' : '')}>
        {!index ? (
          busy && <p>Opening vocabulary…</p>
        ) : session ? (
          <Session session={session} store={store} end={() => go('Today')} />
        ) : (
          <>
            {tab === 'Today' && <Today {...{ index, open, start }} />}
            {tab === 'Library' && (
              <Library {...{ store, index, selected, select, draft, edit, filter, scope, remove }} />
            )}
            {tab === 'Review' && <Setup {...{ index, start }} />}
            {tab === 'Insights' && <Insights {...{ store, index, now, open }} />}
            {tab === 'Manage' && <Manage {...{ store, remove }} />}
          </>
        )}
      </div>
      <ClearGate {...gateProps} />
    </AppLayout>
  );
}
