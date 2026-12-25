import { useState, useEffect } from 'react';
import { results, stamp, stats, wrongs, duration, reasons, source, shortcuts } from './model.js';
export function Keys({ onPick, enabled = true }) {
  useEffect(() => {
    if (!enabled) return;
    const press = (e) => {
      if (
        document.querySelector('.range-select__bar,.clear-gate') ||
        e.defaultPrevented ||
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.target.closest?.('input,select,textarea,[contenteditable]')
      )
        return;
      const result = shortcuts[e.key.toLowerCase()];
      if (result) {
        e.preventDefault();
        onPick(result);
      }
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [enabled, onPick]);
  return null;
}
export function Choices({ pick, busy, saved, keys = false, bookmark = true }) {
  return (
    <div className="ex-choices">
      <Keys onPick={pick} enabled={keys && !busy} />
      {['correct', 'wrong', 'unsure'].map((key, i) => (
        <button
          className={'is-' + key}
          key={key}
          disabled={busy}
          title={results[key][1] + ' (' + (i + 1) + ')'}
          onClick={(e) => {
            if (e.detail < 2) pick(key);
          }}
        >
          <b>{results[key][0]}</b> {results[key][1]}
        </button>
      ))}
      {bookmark && (
        <button
          disabled={busy}
          title="Bookmark (B)"
          aria-label="Bookmark"
          aria-pressed={!!saved}
          onClick={(e) => {
            if (e.detail < 2) pick('save');
          }}
        >
          {saved ? '★' : '☆'}
        </button>
      )}
    </div>
  );
}
export function Feedback({ store }) {
  const { error, message, repeat, refresh, notify, show, undo, busy } = store;
  if (error)
    return (
      <div className="ex-toast ex-error" role="alert">
        {error}
        {repeat && (
          <button disabled={busy} onClick={repeat}>
            Retry
          </button>
        )}
        <button onClick={refresh}>Refresh</button>
      </div>
    );
  if (!message) return null;
  const { p, label, recorded } = message;
  return (
    <div className="ex-toast" role="status">
      <span>{label}</span>
      {recorded && (
        <button disabled={busy} onClick={() => undo(p)}>
          Undo
        </button>
      )}
      <button
        onClick={() => {
          if (recorded) store.setEditId(p.history.at(-1).id);
          show(p.id);
          notify(null);
        }}
      >
        {recorded ? 'Edit / note' : 'Details'}
      </button>
      <button aria-label="Dismiss" onClick={() => notify(null)}>
        ×
      </button>
    </div>
  );
}
export function EditAttempt({ event, p, store, close }) {
  const [status, set] = useState(event.status);
  return (
    <form
      className="ex-edit"
      onSubmit={(e) => {
        e.preventDefault();
        store.write(
          {
            ...Object.fromEntries(new FormData(e.currentTarget)),
            status,
            action: 'edit',
            attemptId: event.id,
            id: p.id,
            revision: p.revision,
            seconds: event.seconds,
          },
          close,
        );
      }}
    >
      <div className="ex-flex">
        <select value={status} aria-label="Result" onChange={(e) => set(e.target.value)}>
          {['correct', 'wrong', 'unsure'].map((k) => (
            <option key={k} value={k}>
              {results[k][1]}
            </option>
          ))}
        </select>
        {status === 'wrong' && (
          <select aria-label="Error reason" name="reason" defaultValue={event.reason}>
            <option value="">Reason (optional)</option>
            {reasons.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        )}
        {status === 'correct' && (
          <select
            aria-label="Difficulty"
            name="rating"
            defaultValue={event.status === 'correct' ? event.rating : 'Good'}
          >
            {['Hard', 'Good', 'Easy'].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        )}
      </div>
      <textarea
        name="note"
        defaultValue={event.note}
        placeholder="What would you do differently?"
        maxLength={2000}
        aria-label="Attempt note"
      />
      <div className="ex-flex">
        <button className="ex-primary" disabled={store.busy}>
          Save changes
        </button>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
export function linksFor(k, id) {
  if (!k) return [];
  return k.attachments
    .filter((a) => a.problem === id)
    .map(({ subject }) => {
      const node = (id) => k.nodes.find((n) => n.id === id)?.label;
      const edge = k.edges.find((e) => 'e:' + e.id === subject);
      return {
        subject,
        label: edge ? [node(edge.source), edge.relation, node(edge.target)].join(' ') : node(subject.slice(2)),
      };
    });
}
export function Detail({ store, open, start }) {
  const { active: p, show, write, busy, remove, link, undo } = store;
  const events = p.history;
  const [editing, edit] = useState('');
  useEffect(() => {
    if (store.editId && events.some((a) => a.id === store.editId)) {
      edit(store.editId);
      store.setEditId('');
    }
  }, [store.editId, events]);

  const pick = (status) =>
    write(
      {
        id: p.id,
        revision: p.revision,
        ...(status === 'save' ? { action: 'save', saved: !p.saved } : { action: 'attempt', status }),
      },
      () => edit(''),
    );
  return (
    <section className="ex-detail">
      <div className="ex-line">
        <button onClick={() => show('')}>← Problems</button>
        <button onClick={() => open(p)}>Open source ↗</button>
      </div>
      <small>{source(p)}</small>
      <h2>{p.text}</h2>
      {p.preview && <img src={p.preview} alt="Selected PDF region" />}
      <div className="ex-flex">
        <b>
          {events.length} {events.length === 1 ? 'attempt' : 'attempts'}
        </b>{' '}
        · {wrongs(p)} wrong · {stats(events).accuracy} correct
      </div>
      <p>{p.due ? 'Next review · ' + stamp(p.due) : 'No review scheduled'}</p>
      <div className="ex-line">
        <h3>New attempt</h3>
        <button className="ex-primary" onClick={() => start([p])}>
          Try again →
        </button>
      </div>
      <Choices {...{ pick, busy, saved: p.saved }} keys={!editing && !store.loading} />
      <small>1 Correct · 2 Wrong · 3 Unsure · B Bookmark</small>
      <div className="ex-line">
        <h3>History</h3>
        {!!events.length && (
          <button disabled={busy} onClick={() => undo(p)}>
            Undo latest
          </button>
        )}
      </div>
      {!events.length && <p>Bookmarking does not count as an attempt.</p>}
      {[...events].reverse().map((event, i) => (
        <article key={event.id}>
          <div className="ex-line">
            <strong className={'is-' + event.status}>
              {results[event.status].join(' ')} · {events.length - i}
            </strong>
            <button onClick={() => edit(editing === event.id ? '' : event.id)}>Edit</button>
          </div>
          <small>
            {[
              stamp(event.at),
              event.reason,
              event.status === 'correct' ? event.rating : '',
              event.seconds != null ? duration(event.seconds) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
          {editing === event.id ? (
            <EditAttempt {...{ p, event, store }} close={() => edit('')} />
          ) : (
            event.note && <p>{event.note}</p>
          )}
        </article>
      ))}
      <h3>Related concepts</h3>
      {linksFor(store.knowledge, p.id).map((l) => (
        <p key={l.subject}>{l.label}</p>
      ))}
      <button onClick={() => link(p)}>＋ Link concept or connection</button>
      <hr />
      <button disabled={busy} className="is-wrong" onClick={() => remove(p)}>
        Delete problem
      </button>
    </section>
  );
}
