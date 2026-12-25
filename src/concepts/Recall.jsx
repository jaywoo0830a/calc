import { useState, useEffect, useRef } from 'react';
import { Activities, Empty, MathNote, Note } from './Common.jsx';
import { MapView } from './Explore.jsx';
import { compareLinks, relations, when } from './model.js';

function Rebuild({ m, session, study, go }) {
  const n = m.byId.get(session.id);
  const saved = m.adj.get(n.id);
  const [guesses, set] = useState([]);
  const [checked, check] = useState(false);
  const result = compareLinks(saved, guesses);
  function add(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const [source, target] = values.direction === 'out' ? [n.id, values.peer] : [values.peer, n.id];
    const edge = { source, target, relation: values.relation.trim() };
    if (!edge.relation || compareLinks(guesses, [edge]).matched.length) return;
    set([...guesses, { ...edge, id: JSON.stringify(edge) }]);
  }
  return (
    <section className="kn-card">
      <div className="kn-line">
        <small>Rebuild · {saved.length} connections</small>
        <button onClick={() => go('Recall')}>Finish</button>
      </div>
      <h2>
        What connects to <MathNote>{n.label}</MathNote>?
      </h2>
      <select value={n.id} aria-label="Center concept" onChange={(e) => study(null, e.target.value)}>
        {m.linked.map((x) => (
          <option value={x.id} key={x.id}>
            {x.label}
          </option>
        ))}
      </select>
      {!checked && (
        <form className="kn-tools" onSubmit={add}>
          <select name="direction" aria-label="Direction">
            <option value="out">Outgoing →</option>
            <option value="in">Incoming ←</option>
          </select>
          <select name="relation" aria-label="Relation">
            {[...new Set([...relations, ...m.edges.map((e) => e.relation)])].sort().map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <select name="peer" aria-label="Neighbor">
            {m.nodes
              .filter((b) => b !== n)
              .map((b) => (
                <option value={b.id} key={b.id}>
                  {b.label}
                </option>
              ))}
          </select>
          <button>Add link</button>
        </form>
      )}
      {checked && (
        <h3>
          Saved map · {result.matched.length} of {saved.length} exact matches
        </h3>
      )}
      {(checked || !!guesses.length) && (
        <MapView
          key={String(checked)}
          m={m}
          n={n}
          edges={checked ? saved : guesses}
          open={(id) => {
            if (m.adj.get(id).length && id !== n.id) study(null, id);
          }}
          onEdge={(e) => (checked ? study(['e:' + e.id]) : set(guesses.filter((g) => g !== e)))}
        />
      )}
      {!checked &&
        guesses.map((e) => (
          <button key={e.id} className="kn-row" onClick={() => set(guesses.filter((g) => g !== e))}>
            {m.byId.get(e.source).label} {e.relation} {m.byId.get(e.target).label} ×
          </button>
        ))}
      {checked ? (
        <>
          {result.missed.map((e) => (
            <p key={e.id}>Missed · {m.items.get('e:' + e.id).label}</p>
          ))}
          {result.extra.map((e) => (
            <p key={e.id}>
              Different · {m.byId.get(e.source).label} {e.relation} {m.byId.get(e.target).label}
            </p>
          ))}
          <div className="kn-actions">
            <button
              onClick={() => {
                check(false);
                set([]);
              }}
            >
              Try again
            </button>
            {!!result.missed.length && (
              <button className="primary" onClick={() => study(result.missed.map((e) => 'e:' + e.id))}>
                Practice missed links
              </button>
            )}
          </div>
        </>
      ) : (
        <button className="primary" onClick={() => check(true)}>
          Compare with saved map
        </button>
      )}
    </section>
  );
}

function Card({ m, subject, save, busy, advance, problem }) {
  const item = m.items.get(subject);
  const [show, reveal] = useState(false);
  const [confidence, choose] = useState('');
  if (!item) return <p>This item was removed. Finish the round to refresh your queue.</p>;
  const edge = !!item.source;
  const hasNote = item.summary || item.example || item.boundary || item.intuition || item.formula || item.quote;
  async function rate(rating) {
    const result = await save('review', { subject, rating, confidence, reps: m.cards.get(subject)?.reps || 0 });
    if (result) advance(result.history[0]);
  }
  return (
    <>
      <small>
        {edge ? 'Connection' : 'Concept'} · {show ? 'Compare your answer' : 'From memory'}
      </small>
      <h2>
        {edge ? (
          <>
            <MathNote>{m.byId.get(item.source).label}</MathNote> →{' '}
            <MathNote>{m.byId.get(item.target).label}</MathNote>
          </>
        ) : (
          <MathNote>{item.label}</MathNote>
        )}
      </h2>
      <p>
        {edge
          ? 'What is the relationship, and why does it hold?'
          : 'Explain this in your own words. Can you give an example?'}
      </p>
      <textarea
        aria-label="Your answer"
        placeholder="Think aloud or jot down your answer. This draft stays in this round."
        readOnly={show}
      />
      {!show ? (
        <>
          <div className="kn-actions">
            <small>Confidence</small>
            {['Unsure', 'Likely', 'Certain'].map((c) => (
              <button key={c} aria-pressed={c === confidence} onClick={() => choose(confidence === c ? '' : c)}>
                {c}
              </button>
            ))}
          </div>
          <button className="primary" onClick={() => reveal(true)}>
            Reveal answer
          </button>
        </>
      ) : (
        <>
          <aside>
            {edge ? (
              <>
                <strong>
                  <MathNote>{item.label}</MathNote>
                </strong>
                <p>
                  <MathNote>{item.reason}</MathNote>
                </p>
              </>
            ) : hasNote ? (
              <Note item={item} />
            ) : (
              <p>No written answer yet. Check whether you can explain the idea and give a concrete example.</p>
            )}
          </aside>
          {m.attached.get(subject).map((p) => (
            <button key={p.id} onClick={() => problem(p)}>
              ↗ {p.status} · {p.text}
            </button>
          ))}
          <h3>How well did you remember?</h3>
          <div className="kn-ratings">
            {['Again', 'Hard', 'Good', 'Easy'].map((r, i) => (
              <button key={r} className={i === 2 ? 'primary' : ''} disabled={busy} onClick={() => rate(r)}>
                {r}
                <span>{['Forgot', 'With effort', 'Correct', 'Effortless'][i]}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
function Round(props) {
  const { m, session, go, study } = props;
  const [done, record] = useState([]);
  const top = useRef();
  useEffect(() => {
    if (done.length) top.current?.scrollIntoView({ block: 'start' });
  }, [done.length]);
  const keys = session.keys;
  const current = keys[done.length];
  return (
    <section className="kn-card" ref={top}>
      <div className="kn-line">
        <small>
          {done.length} / {keys.length} reviewed
        </small>
        <button disabled={props.busy} onClick={() => go('Recall')}>
          Finish
        </button>
      </div>
      <progress max={keys.length} value={done.length} />
      {done.length > 0 && (
        <p role="status">
          Last answer · {done.at(-1).rating} · Next review {when(done.at(-1).due)}
        </p>
      )}
      {current ? (
        <Card key={current} {...props} subject={current} advance={(row) => record([...done, row])} />
      ) : (
        <>
          <h2>Round complete</h2>
          <p>Next reviews</p>
          {done.map((r) => (
            <div key={r.id} className="kn-row">
              <MathNote>{m.items.get(r.subject)?.label}</MathNote>
              <small>
                {r.rating} · {when(r.due)}
              </small>
            </div>
          ))}
          <div className="kn-actions">
            <button onClick={() => go('Today')}>Back to Today</button>
            {!!m.queue.length && (
              <button className="primary" onClick={() => study(m.queue.slice(0, 10))}>
                Continue review
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
export default function Recall(props) {
  const { m, session, study } = props;
  if (!m.nodes.length) return <Empty {...props} />;
  return (
    <div className="kn-wrap kn-recall">
      {session?.id ? (
        <Rebuild {...props} />
      ) : session ? (
        <Round {...props} />
      ) : (
        <>
          <h2>Recall</h2>
          <p>Answer first, then compare. Your rating schedules the next review for that concept or connection.</p>
          {['Due & new', 'Again or hard', 'Linked to wrong problems', 'All connections', 'All concepts'].map(
            (label, i) => {
              const list = [
                m.queue,
                m.weak,
                m.wrong,
                m.edges.map((e) => 'e:' + e.id),
                m.nodes.map((n) => 'n:' + n.id),
              ][i];
              return (
                <button
                  key={label}
                  className="kn-row"
                  disabled={!list.length}
                  onClick={() => study(list.slice(0, 10))}
                >
                  {label}
                  <small>{list.length} available · Start up to 10 →</small>
                </button>
              );
            },
          )}
          <h3>Practice connections</h3>
          <Activities {...props} />
        </>
      )}
    </div>
  );
}
