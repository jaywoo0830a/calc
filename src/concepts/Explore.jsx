import { useState, useRef } from 'react';
import { MathNote, Note, Status, Empty } from './Common.jsx';
import { matches, other, sourceOf } from './model.js';

function List({ m, open, filter = {}, setFilter, study, compact = false }) {
  const { q = '', doc = '', tag = '', kind = 'Concepts' } = filter;
  const change = (delta) => setFilter({ ...filter, ...delta });
  const docs = [...new Set(m.nodes.map(sourceOf).filter(Boolean))];
  const tags = [...new Set(m.nodes.flatMap((n) => n.tags || []))].sort();
  const valid = (n) =>
    (!doc || sourceOf(n) === doc) &&
    (!filter.archiveId || filter.archiveId === n.archiveId) &&
    (!tag || n.tags?.includes(tag));
  const keys = [...m.items]
    .filter(([key, n]) => {
      if (!matches(n, q)) return false;
      if (kind === 'Connections') return n.source && (valid(m.byId.get(n.source)) || valid(m.byId.get(n.target)));
      return !n.source && valid(n) && (kind !== 'Unconnected' || !m.adj.get(n.id).length);
    })
    .map(([key]) => key);
  return (
    <section className="kn-list">
      <div className="kn-tools">
        <input
          type="search"
          placeholder="Search notes…"
          aria-label="Search notes"
          value={q}
          onChange={(e) => change({ q: e.target.value })}
        />
        {!compact && (
          <select aria-label="Show" value={kind} onChange={(e) => change({ kind: e.target.value })}>
            {['Concepts', 'Connections', 'Unconnected'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        )}
        {!!tags.length && (
          <select aria-label="Collection" value={tag} onChange={(e) => change({ tag: e.target.value })}>
            <option value="">All collections</option>
            {tags.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        )}
        {!compact && (
          <select
            aria-label="Document"
            value={doc}
            onChange={(e) => change({ doc: e.target.value, archiveId: null })}
          >
            <option value="">All documents</option>
            {[...new Set([...docs, doc].filter(Boolean))].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        )}
        {(q || tag || doc || kind !== 'Concepts') && <button onClick={() => setFilter({})}>Reset</button>}
      </div>
      <div className="kn-line">
        <small>
          {keys.length} {kind.toLowerCase()}
        </small>
        {!compact && !!keys.length && <button onClick={() => study(keys)}>Practice selection →</button>}
      </div>
      {keys.map((key) => {
        const n = m.items.get(key);
        return (
          <button className="kn-row" key={key} onClick={() => open(n.source || n.id, n.source ? n.id : '')}>
            <div>
              <MathNote>{n.label}</MathNote>
              {!compact && (
                <small>
                  {[
                    ...(n.tags || []),
                    sourceOf(n).split('/').pop(),
                    n.source ? n.reason : m.adj.get(n.id).length + ' links',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              )}
            </div>
            {!compact && <Status card={m.cards.get(key)} />}
          </button>
        );
      })}
      {!keys.length && <p>No matches.</p>}
    </section>
  );
}
export function Library(props) {
  return (
    <div className="kn-wrap">
      <h2>Library</h2>
      <List {...props} />
      {!props.m.nodes.length && <Empty {...props} />}
    </div>
  );
}

// Bounded, two-column layout keeps arrows and their labels aligned at any degree.
export function MapView({ m, n, open, edges, onEdge }) {
  const [page, setPage] = useState(0);
  const start = page * 6 < edges.length ? page * 6 : 0;
  const visible = edges.slice(start, start + 6);
  const h = Math.max(275, visible.length * 84);
  return (
    <div className="kn-map">
      <div style={{ height: h }}>
        <svg viewBox={'0 0 1000 ' + h} preserveAspectRatio="none" aria-hidden="true">
          {visible.map((e, i) => {
            const y = ((i + 0.5) * h) / visible.length;
            return (
              <path
                key={e.id}
                d={'M 245 ' + h / 2 + ' C 334 ' + h / 2 + ' 306 ' + y + ' 410 ' + y + ' H 772'}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
        <button className="kn-center" onClick={() => open(n.id)} title={n.label}>
          <MathNote>{n.label}</MathNote>
        </button>
        {visible.map((e, i) => {
          const b = m.byId.get(other(e, n.id));
          return (
            <div key={e.id} className="kn-branch" style={{ top: ((i + 0.5) * 100) / visible.length + '%' }}>
              <button className="kn-verb" title={e.relation} onClick={() => onEdge(e)}>
                {e.source !== n.id ? '← ' : ''}
                {e.relation}
                {e.source === n.id ? ' →' : ''}
              </button>
              <button title={b.label} onClick={() => open(b.id)}>
                <MathNote>{b.label}</MathNote>
              </button>
            </div>
          );
        })}
        {!visible.length && <p>Connect another idea to grow this map.</p>}
      </div>
      {edges.length > 6 && (
        <footer>
          <button disabled={!start} onClick={() => setPage(start / 6 - 1)}>
            ←
          </button>
          {start + 1}–{start + visible.length} of {edges.length}
          <button disabled={start + 6 >= edges.length} onClick={() => setPage(start / 6 + 1)}>
            →
          </button>
        </footer>
      )}
    </div>
  );
}
function ProblemLinks({ m, subject, edit, save, problem, reviewProblems, busy }) {
  return (
    <>
      <button onClick={() => edit('attach', { subject })}>＋ Problem</button>
      {!!m.attached.get(subject).length && (
        <button onClick={() => reviewProblems(m.attached.get(subject))}>Review linked problems →</button>
      )}
      {m.attached.get(subject).map((p) => (
        <div className="kn-line kn-problem" key={p.id}>
          <button onClick={() => problem(p)}>
            ↗ {p.status} · {p.text}
          </button>
          <button
            disabled={busy}
            aria-label="Unlink problem"
            onClick={() => save('detach', { problem: p.id, subject })}
          >
            ×
          </button>
        </div>
      ))}
    </>
  );
}
export function Explore(props) {
  const { m, focus, edit, study, open, remove } = props;
  const [filter, setFilter] = useState({});
  const { activeEdge: edge, setActiveEdge: setEdge } = props;
  const [expanded, toggle] = useState(false);
  const inspector = useRef();
  function inspect(id) {
    setEdge(id);
    if (window.matchMedia('(max-width:46rem)').matches)
      requestAnimationFrame(() => inspector.current?.scrollIntoView({ block: 'start' }));
  }
  const n = m.byId.get(focus) || m.nodes[0];
  if (!n) return <Empty edit={edit} />;
  const edges = m.adj.get(n.id);
  const selected = edges.find((e) => e.id === edge);
  const subject = selected ? 'e:' + edge : 'n:' + n.id;
  const item = m.items.get(subject);
  const jump = (id) => {
    toggle(false);
    open(id);
  };
  return (
    <div className="kn-explore">
      <div className={'kn-browser' + (expanded ? ' is-open' : '')}>
        <button className="kn-browse" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
          {expanded ? 'Hide list ↑' : 'Browse ' + m.nodes.length + ' concepts ↓'}
        </button>
        <List {...props} compact filter={filter} setFilter={setFilter} open={jump} />
      </div>
      <section>
        <div className="kn-line">
          <small>
            Local map · {edges.length} {edges.length === 1 ? 'link' : 'links'}
          </small>
          <div>
            {m.nodes.length > 1 && <button onClick={() => edit('link', { from: n })}>＋ Connect</button>}
            <button className="primary" onClick={() => edit('concept', { from: n })}>
              ＋ Linked idea
            </button>
          </div>
        </div>
        <MapView
          key={n.id}
          {...{ m, n, edges }}
          open={(id) => (id === n.id ? inspect('') : jump(id))}
          onEdge={(e) => inspect(e.id)}
        />
        <div className="kn-line">
          <h3>Connections</h3>
          {!!edges.length && <button onClick={() => study(null, n.id)}>Rebuild →</button>}
        </div>
        {edges.map((e) => (
          <button key={e.id} className="kn-row" aria-pressed={edge === e.id} onClick={() => inspect(e.id)}>
            <MathNote>{m.items.get('e:' + e.id).label}</MathNote>
            <Status card={m.cards.get('e:' + e.id)} />
          </button>
        ))}
        {!edges.length && <p>Add a linked idea, or connect this concept to one in your library.</p>}
      </section>
      <aside ref={inspector} className="kn-card kn-inspect">
        {selected && <button onClick={() => setEdge('')}>← Back to concept</button>}
        <small>
          {selected ? 'Connection' : 'Concept'} · <Status card={m.cards.get(subject)} />
        </small>
        <h2>
          <MathNote>{item.label}</MathNote>
        </h2>
        <div className="kn-actions">
          <button className="primary" onClick={() => study([subject])}>
            Recall
          </button>
          <button onClick={() => (selected ? edit('link', { item, from: n }) : edit('concept', { item }))}>
            Edit
          </button>
        </div>
        {selected ? (
          <>
            <p>
              <MathNote>{item.reason || 'Edit to add an explanation.'}</MathNote>
            </p>
            <button onClick={() => jump(other(selected, n.id))}>Explore other end →</button>
          </>
        ) : (
          <>
            <div>
              {n.tags?.map((t) => (
                <button key={t} onClick={() => props.library({ tag: t })}>
                  #{t}
                </button>
              ))}
            </div>
            <Note item={n} source={props.source} />
            {!n.summary && <button onClick={() => edit('concept', { item })}>＋ Explain in your words</button>}
          </>
        )}
        <hr />
        <ProblemLinks {...props} subject={subject} />
        <hr />
        <button
          className="danger"
          disabled={props.busy}
          onClick={() => remove(selected ? 'link' : 'concept', item.id)}
        >
          Delete {selected ? 'connection' : 'concept'}
        </button>
      </aside>
    </div>
  );
}
