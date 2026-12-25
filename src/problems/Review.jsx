import { useEffect, useRef, useState } from 'react';
import { Choices, EditAttempt } from './Controls.jsx';
import { duration, stamp, stats, results, source } from './model.js';

function Answer({ p, store, advance, skip, index, total, finish, ready, restore }) {
  const [recorded, set] = useState('');
  const [editing, edit] = useState(false);
  const [seconds, tick] = useState(0);
  const [paused, pause] = useState(false);
  const lock = useRef(false);
  const event = p.history.find((e) => e.id === recorded);
  useEffect(() => {
    if (event || paused || !ready) return;
    const t = setInterval(() => {
      if (!document.hidden) tick((v) => Math.min(v + 1, 86400));
    }, 1000);
    return () => clearInterval(t);
  }, [event, paused, ready]);
  function pick(status) {
    if (lock.current || !ready) return;
    if (status === 'save') return store.write({ action: 'save', saved: !p.saved, id: p.id, revision: p.revision });
    lock.current = true;
    store
      .write({ action: 'attempt', id: p.id, revision: p.revision, status, seconds }, (item) => {
        set(item.history.at(-1).id);
        store.notify(null);
      })
      .finally(() => {
        lock.current = false;
      });
  }
  return (
    <>
      <div className="ex-line">
        <small>
          Review · {index + 1} / {total}
        </small>
        <button onClick={() => pause(!paused)} disabled={!!event}>
          {duration(seconds)} {paused ? '▶' : 'Ⅱ'}
        </button>
        <button disabled={store.busy} onClick={finish}>
          End review
        </button>
      </div>
      <progress value={index + (event ? 1 : 0)} max={total} />
      {!ready ? (
        <div className="ex-line">
          <small>{source(p)}</small>
          <button onClick={restore}>Return to question</button>
          <button onClick={skip}>Skip</button>
        </div>
      ) : event ? (
        <>
          <div className="ex-line">
            <b className={'is-' + event.status}>{results[event.status].join(' ')}</b>
            <small>Next · {stamp(p.due)}</small>
          </div>
          {editing ? (
            <EditAttempt
              {...{ p, event, store }}
              close={() => {
                edit(false);
                store.notify(null);
              }}
            />
          ) : (
            <div className="ex-line">
              <button disabled={store.busy} onClick={() => store.undo(p)}>
                Undo
              </button>
              <button onClick={() => edit(true)}>
                {event.status === 'wrong'
                  ? 'Error reason / note'
                  : event.status === 'correct'
                    ? 'Difficulty / note'
                    : 'Edit / note'}
              </button>
              <button className="ex-primary" onClick={() => advance(event)}>
                Next →
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="ex-line">
            <strong title={p.text}>{p.text}</strong>
            <button disabled={store.busy} onClick={skip}>
              Skip →
            </button>
          </div>
          <Choices pick={pick} keys={!paused} busy={store.busy || paused} saved={p.saved} />
        </>
      )}
    </>
  );
}
export default function Review({ ids, store, finish, open, context }) {
  const [done, record] = useState([]);
  const index = done.length;
  const p = store.items.find((p) => p.id === ids[index]);
  const events = done.filter(Boolean);
  const totals = stats(events);
  const ready =
    !context.navigating &&
    p &&
    p.archiveId === context.archiveId &&
    p.doc_path === context.doc_path &&
    (!p.page || context.page === p.page);
  function advance(event) {
    const next = store.items.find((item) => item.id === ids[index + 1]);
    record([...done, event]);
    if (next) open(next);
  }
  return (
    <section className="ex-review" aria-label="Review session">
      {p ? (
        <Answer
          key={p.id}
          {...{ p, store, ready, advance, index, total: ids.length, finish }}
          restore={() => open(p)}
          skip={() => advance(null)}
        />
      ) : index < ids.length ? (
        <>
          <p>Problem unavailable</p>
          <button onClick={() => advance(null)}>Skip</button>
          <button onClick={finish}>Finish</button>
        </>
      ) : (
        <>
          <h2>Review complete</h2>
          <p>
            {totals.correct} correct · {totals.wrong} wrong · {totals.unsure} unsure ·{' '}
            {done.length - events.length} skipped
          </p>
          <button className="ex-primary" onClick={finish}>
            Return to reading
          </button>
        </>
      )}
    </section>
  );
}
