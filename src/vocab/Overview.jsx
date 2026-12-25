import { days, when } from './model.js';
import { parseRows, download } from './transfer.js';
import { Link } from 'react-router-dom';

export function Today({ index, open, start, store }) {
  const { fresh, due, difficult, inbox, words, cards } = index;
  const ready = due.concat(fresh);
  const upcoming = cards.filter((c) => !c.waiting && c.due > Date.now()).sort((a, b) => a.due - b.due);
  const recent = [...words.values()].slice(0, 5);
  return (
    <div className="lex-today">
      <section className="lex-hero lex-paper">
        <p className="lex-kicker">
          {new Date().toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}
        </p>
        <h2>
          {ready.length
            ? ready.length + ' ' + (ready.length === 1 ? 'meaning' : 'meanings') + ' ready'
            : inbox.length
              ? 'From reading to recall'
              : words.size
                ? 'You’re caught up'
                : 'Start with a word'}
        </h2>
        <p>
          {ready.length
            ? 'Review due meanings first, then introduce new ones.'
            : inbox.length
              ? 'Give a saved word a meaning to unlock its first review.'
              : upcoming.length
                ? 'Next review · ' + when(upcoming[0].due)
                : 'Select a word in a document and choose Lookup to save its sentence.'}
        </p>
        <div className="lex-row">
          {ready.length ? (
            <button className="lex-primary" onClick={() => start(ready, 'Meaning')}>
              Review {Math.min(ready.length, 10)} →
            </button>
          ) : inbox.length ? (
            <button className="lex-primary" onClick={() => open(inbox[0].word)}>
              Open inbox →
            </button>
          ) : (
            <Link className="lex-primary" to="/viewer">
              Open Viewer →
            </Link>
          )}
        </div>
      </section>
      <div className="lex-counters">
        {[
          ['Due', due],
          ['New', fresh],
          ['Difficult', difficult],
          ['Inbox', inbox],
        ].map(([label, list]) => (
          <button key={label} onClick={() => open('', label)}>
            <strong>{list.length}</strong>
            <span>{label}</span>
            <small>{label === 'Inbox' ? 'words' : 'meanings'}</small>
          </button>
        ))}
      </div>
      <section className="lex-paper">
        <header>
          <h3>Recent words</h3>
          <button onClick={() => open('')}>Library →</button>
        </header>
        {!recent.length && <p>Your latest lookups will appear here.</p>}
        {recent.map((w) => (
          <button className="lex-line" key={w.word} onClick={() => open(w.word)}>
            <b>{w.word}</b>
            <small>{w.cards[0]?.meaning || w.sources[0]?.sentence || 'Add meaning'}</small>
          </button>
        ))}
      </section>
      <section className="lex-paper">
        <h3>{inbox.length ? 'Needs a meaning' : 'Up next'}</h3>
        {inbox.length ? (
          inbox.slice(0, 5).map((w) => (
            <button className="lex-line" key={w.word} onClick={() => open(w.word)}>
              {w.word}
              <small>Add meaning →</small>
            </button>
          ))
        ) : upcoming.length ? (
          upcoming.slice(0, 5).map((c) => (
            <button className="lex-line" key={c.id} onClick={() => open(c.word)}>
              {c.word}
              <small>{when(c.due)}</small>
            </button>
          ))
        ) : (
          <p>Rate your recall after each prompt to schedule the next review.</p>
        )}
      </section>
    </div>
  );
}
export function Insights({ store, index, now, open }) {
  const { reviews } = store.data;
  const counts = days(reviews, now);
  const attempts = reviews.filter((r) => r.correct !== null);
  const score = attempts.filter((r) => r.correct).length;
  return (
    <section className="lex-paper lex-insights">
      <p className="lex-kicker">Review history</p>
      <h2>
        {reviews.length} ratings · {counts.at(-1).count} today
      </h2>
      <div className="lex-heat">
        {counts.map((day) => (
          <i
            key={day.date}
            title={day.date + ' · ' + day.count}
            style={{ opacity: day.count ? Math.min(1, 0.35 + 0.1 * day.count) : 0.09 }}
          />
        ))}
      </div>
      <small>Last 84 days · Darker squares indicate more reviews.</small>
      <h3>Typed recall</h3>
      <p>
        {attempts.length
          ? score +
            ' of ' +
            attempts.length +
            ' exact answers · ' +
            Math.round((100 * score) / attempts.length) +
            '%'
          : 'Try Word or Cloze to measure typed recall.'}
      </p>
      <h3>Needs attention</h3>
      <p>Last rated Again or Hard, or missed at least twice in a third or more of all attempts.</p>
      {index.difficult.map((c) => (
        <button key={c.id} className="lex-line" onClick={() => open(c.word)}>
          {c.word} · {c.topic || c.meaning}
          <small>
            {c.misses} misses / {c.reps}
          </small>
        </button>
      ))}
      {!index.difficult.length && <p>No difficult meanings yet.</p>}
      <h3>Latest reviews</h3>
      {reviews.slice(0, 12).map((r, i) => (
        <p key={i}>
          {index.cards.find((c) => c.id === r.sense)?.word} · {r.mode} · {r.rating}{' '}
          <small>{new Date(r.reviewed).toLocaleString()}</small>
        </p>
      ))}
    </section>
  );
}
export function Manage({ store, remove }) {
  const { data, pinned, pin, offline, busy, save, fail } = store;
  async function upload(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 5000000) throw Error('Choose a file smaller than 5 MB.');
      const rows = parseRows(await file.text(), /\.json$/i.test(file.name));
      if (confirm('Import ' + rows.length + ' rows? Existing meanings will be kept.'))
        await save({ action: 'import', rows });
    } catch (err) {
      fail(err.message);
    }
  }
  return (
    <section className="lex-paper lex-manage">
      <h2>Manage vocabulary</h2>
      <h3>Offline review</h3>
      <p>
        Keep a copy of your library, excerpts, concept labels and review history in this browser. On a shared
        device, leave this off. Ratings sync when you return to Vocabulary online.
      </p>
      <button onClick={pin} disabled={offline || busy}>
        {pinned ? 'Remove offline copy' : 'Enable offline review'}
      </button>
      <h3>Transfer words</h3>
      <p>
        CSV or JSON · word, meaning, topic, example, related. Linked sentences are used for missing examples.
        Review history, links and schedules stay here.
      </p>
      <div className="lex-row">
        {['csv', 'json'].map((f) => (
          <button key={f} onClick={() => download(data, f)}>
            Export {f.toUpperCase()}
          </button>
        ))}
      </div>
      <label>
        Import up to 5,000 rows
        <input type="file" disabled={offline || busy} accept=".csv,.json" onChange={upload} />
      </label>
      <h3>Delete library</h3>
      <p>
        Remove all words, source sentences, meanings and reviews from the server. Original documents and concepts
        are kept.
      </p>
      <button
        className="lex-danger"
        disabled={offline || busy}
        onClick={() => remove('Permanently delete the entire vocabulary library?', { type: 'all' })}
      >
        Delete all vocabulary
      </button>
    </section>
  );
}
