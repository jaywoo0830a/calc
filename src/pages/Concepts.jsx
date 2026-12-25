import { useEffect, useState, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout.jsx';
import ClearGate from '../components/ClearGate.jsx';
import { useClearGate } from '../hooks/useClearGate.js';
import { api } from '../lib/api.js';
import { setPendingConcept } from '../lib/conceptJump.js';
import { setPendingProblem, setReview } from '../lib/problemJump.js';
import { buildIndex } from '../concepts/model.js';
import Today from '../concepts/Today.jsx';
import { Explore, Library } from '../concepts/Explore.jsx';
import Recall from '../concepts/Recall.jsx';
import Forms from '../concepts/Forms.jsx';

export default function Concepts() {
  const nav = useNavigate();
  const { state } = useLocation();
  const [tab, setTab] = useState(state?.focus ? 'Explore' : state?.document ? 'Library' : 'Today');
  const [filter, setFilter] = useState({ doc: state?.document || '', archiveId: state?.archiveId });
  const [activeEdge, setActiveEdge] = useState('');
  const [focus, setFocus] = useState(state?.focus || '');
  const [form, setForm] = useState(
    state?.capture
      ? { type: 'concept', item: state.capture }
      : state?.problem
        ? { type: 'attach', problem: state.problem }
        : null,
  );
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [session, setSession] = useState(null);
  const { requireClear, gateProps } = useClearGate();
  const lock = useRef(false);
  const body = useRef();
  const [refresh, reload] = useState(0);
  useEffect(() => {
    if (state) nav('/concepts', { replace: true, state: null });
  }, [state, nav]);
  useEffect(() => {
    let active = true;
    setError('');
    Promise.all([api.knowledge(), api.listProblems()])
      .then(([d, problems]) => {
        if (active) {
          setData({ ...d, problems });
          if (refresh) {
            setSession(null);
            setActiveEdge('');
          }
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [refresh]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [tab, focus, session]);
  const m = useMemo(() => data && buildIndex(data, now), [data, now]);
  useEffect(() => {
    if (error && !form) body.current?.scrollTo(0, 0);
  }, [error, form]);
  function go(name) {
    setTab(name);
    setSession(null);
    setError('');
  }
  function open(id, edge = '') {
    setFocus(id);
    setActiveEdge(edge);
    go('Explore');
  }
  function edit(type, props = {}) {
    setError('');
    setForm({ type, ...props });
  }
  function library(f) {
    setFilter(f);
    go('Library');
  }
  const round = useRef(0);
  function study(keys, id) {
    setSession({ keys, id, key: ++round.current });
    setTab('Recall');
  }
  function reviewProblems(list) {
    setReview(list.map(p => p.id));
    nav('/viewer');
  }
  function problem(p) {
    setPendingProblem(p);
    nav('/viewer');
  }
  function source(n) {
    setPendingConcept(n);
    nav('/viewer');
  }
  async function save(action, payload) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await api.writeKnowledge(action, payload);
      setData((old) => ({ ...result, problems: old.problems }));
      setNow(Date.now());
      return result;
    } catch (e) {
      setError(e.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function remove(type, id) {
    const msg =
      type === 'concept'
        ? 'Delete this concept, its connections and their review history?'
        : 'Delete this connection and its review history?';
    if (!window.confirm(msg)) return;
    requireClear(msg, async () => {
      if ((await save('remove-' + type, { id })) && type === 'concept') go('Library');
    });
  }
  const ui = {
    m,
    go,
    open,
    edit,
    library,
    study,
    source,
    problem,
    reviewProblems,
    save,
    busy,
    remove,
    focus,
    activeEdge,
    setActiveEdge,
    filter,
    setFilter,
    session,
  };
  return (
    <AppLayout className="knowledge">
      <header className="kn-bar">
        <h1>Concepts</h1>
        <nav aria-label="Concept workspace">
          {['Today', 'Explore', 'Recall', 'Library'].map((t) => (
            <button
              key={t}
              disabled={!m || busy}
              aria-current={t === tab ? 'page' : undefined}
              onClick={() => {
                if (t !== tab) go(t);
              }}
            >
              {t}
            </button>
          ))}
        </nav>
        <button className="primary" disabled={!m || busy} onClick={() => edit('concept')}>
          ＋ New concept
        </button>
      </header>
      <div ref={body} className="kn-body">
        {error && (!form || !m) && (
          <div role="alert">
            {error} <button onClick={() => reload((v) => v + 1)}>Refresh</button>
          </div>
        )}
        {!m && !error && <p role="status">Opening notebook…</p>}
        {m &&
          (tab === 'Today' ? (
            <Today {...ui} />
          ) : tab === 'Library' ? (
            <Library {...ui} />
          ) : tab === 'Explore' ? (
            <Explore {...ui} />
          ) : (
            <Recall {...ui} key={session?.key || 'menu'} />
          ))}
      </div>
      {form && m && (
        <Forms
          {...ui}
          key={form.type}
          form={form}
          error={error}
          close={() => {
            setForm(null);
            setError('');
          }}
        />
      )}
      <ClearGate {...gateProps} />
    </AppLayout>
  );
}
