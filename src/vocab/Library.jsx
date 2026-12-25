import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { setPendingConcept } from '../lib/conceptJump.js';
import { Dictionary, Speak } from './Dictionary.jsx';
import { matches, normalize, when } from './model.js';

function Editor({ draft, entry, store, done, cancel }) {
  const sources = entry?.sources || [];
  const [selected, select] = useState(draft.source ?? ((!draft.id && sources[0]?.id) || ''));
  async function save(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (await store.save({ ...values, action: 'save', id: draft.id, version: draft.version }))
      done(normalize(values.word));
  }
  return (
    <form className="lex-paper lex-editor" onSubmit={save}>
      <header>
        <h2>{draft.id ? 'Edit meaning' : draft.word ? 'Add meaning' : 'Add word'}</h2>
        <button type="button" disabled={store.busy} onClick={cancel}>
          Cancel
        </button>
      </header>
      <label>
        Word or phrase
        <input
          autoFocus={!draft.word}
          name="word"
          readOnly={!!draft.word}
          required
          maxLength={100}
          defaultValue={draft.word}
        />
      </label>
      <label>
        Meaning
        <textarea
          autoFocus={!!draft.word}
          name="meaning"
          required
          maxLength={1000}
          defaultValue={draft.meaning}
          placeholder="Explain it in your own words."
        />
      </label>
      <label>
        Topic
        <input name="topic" maxLength={80} defaultValue={draft.topic} placeholder="Optional field or usage" />
      </label>
      {sources.length > 0 && (
        <label>
          Source sentence
          <select name="source" value={selected} onChange={(e) => select(e.target.value)}>
            <option value="">No linked sentence</option>
            {sources.map((s) => (
              <option value={s.id} key={s.id}>
                {s.sentence}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Example
        <textarea
          name="example"
          defaultValue={draft.example}
          maxLength={1000}
          placeholder="Use the exact term for a cloze prompt."
        />
      </label>
      <label>
        Related or easily confused terms
        <input name="related" defaultValue={draft.related} maxLength={500} placeholder="Separate with commas" />
      </label>
      <label>
        Linked concept
        <select name="concept" defaultValue={draft.concept || ''}>
          <option value="">None</option>
          {store.data.concepts.map((c) => (
            <option value={c.id} key={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <button className="lex-primary" disabled={store.busy || store.offline}>
        Save meaning
      </button>
    </form>
  );
}
function Detail({ entry, index, store, edit, open, back, remove }) {
  const navigate = useNavigate();
  const [dictionary, show] = useState(false);
  const [compare, pair] = useState('');
  const { word, cards, sources } = entry;
  const locked = store.busy || store.offline;
  const move = (c, direction) => store.save({ action: 'move', id: c.id, version: c.version, direction });
  const neighbors = new Set(cards.flatMap((c) => c.related.split(',').map(normalize)).filter(Boolean));
  for (const c of index.cards)
    if (c.word !== word && c.concept && cards.some((t) => t.concept === c.concept)) neighbors.add(c.word);
  const peer = index.words.get(compare);
  return (
    <article className="lex-paper lex-detail">
      <button className="lex-back" onClick={back}>
        ← All words
      </button>
      <header>
        <h2>{word}</h2>
        <Speak word={word} />
      </header>
      <small>
        {entry.hits} {entry.hits === 1 ? 'lookup' : 'lookups'} ·{' '}
        {new Date(entry.last).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })}
      </small>
      <header>
        <h3>Meanings · {cards.length}</h3>
        <button disabled={locked} onClick={() => edit({ word })}>
          + Add meaning
        </button>
      </header>
      {!cards.length && <p>Choose a definition or write a meaning to start reviewing.</p>}
      {cards.map((c, i) => {
        const concept = store.data.concepts.find((n) => n.id === c.concept);
        return (
          <section key={c.id} className="lex-sense">
            <small>
              {c.topic || 'General'} · {c.waiting ? 'Pending sync' : when(c.due)} · {c.reps}{' '}
              {c.reps === 1 ? 'review' : 'reviews'}
            </small>
            <h3>{c.meaning}</h3>
            {c.example && <p>{c.example}</p>}
            {c.context && (
              <blockquote>
                {c.context.sentence}
                <br />
                <button
                  onClick={() => {
                    setPendingConcept(c.context);
                    navigate('/viewer');
                  }}
                >
                  Open source ↗
                </button>
              </blockquote>
            )}
            {concept && (
              <button onClick={() => navigate('/concepts', { state: { focus: concept.id } })}>
                Concept · {concept.label} ↗
              </button>
            )}
            <div className="lex-row">
              <button disabled={locked} onClick={() => edit(c)}>
                Edit
              </button>
              {i > 0 && (
                <button disabled={locked} aria-label="Move up" onClick={() => move(c, 'up')}>
                  ↑
                </button>
              )}
              {i < cards.length - 1 && (
                <button disabled={locked} aria-label="Move down" onClick={() => move(c, 'down')}>
                  ↓
                </button>
              )}
              <button
                disabled={locked}
                className="lex-danger"
                onClick={() =>
                  remove('Delete this meaning and its reviews?', { type: 'sense', id: c.id, version: c.version })
                }
              >
                Delete
              </button>
            </div>
          </section>
        );
      })}
      <button onClick={() => show(!dictionary)} aria-expanded={dictionary}>
        {dictionary ? 'Hide dictionary' : 'Look up in Wiktionary'}
      </button>
      {dictionary && <Dictionary word={word} choose={locked ? null : (d) => edit({ word, ...d })} />}
      {sources.length > 0 && (
        <>
          <h3>Source sentences</h3>
          {sources.map((s) => (
            <section key={s.id} className="lex-source">
              <blockquote>{s.sentence}</blockquote>
              <div className="lex-row">
                <button
                  title={s.filePath}
                  onClick={() => {
                    setPendingConcept(s);
                    navigate('/viewer');
                  }}
                >
                  {s.filePath.split('/').pop()}
                  {s.pageNumber ? ' · p. ' + s.pageNumber : ''} ↗
                </button>
                <button disabled={locked} onClick={() => edit({ word, source: s.id })}>
                  Add meaning
                </button>
                <button
                  disabled={locked}
                  className="lex-danger"
                  onClick={() => remove('Remove this sentence?', { type: 'source', id: s.id })}
                >
                  Remove
                </button>
              </div>
            </section>
          ))}
        </>
      )}
      {neighbors.size > 0 && (
        <>
          <h3>Related terms</h3>
          <div className="lex-row">
            {[...neighbors].map((n) =>
              index.words.has(n) ? (
                <button onClick={() => pair(n)} key={n}>
                  {n}
                </button>
              ) : (
                <span key={n}>{n}</span>
              ),
            )}
          </div>
        </>
      )}
      {index.words.size > 1 && (
        <label>
          Compare with
          <select value={compare} onChange={(e) => pair(e.target.value)}>
            <option value="">Choose another term</option>
            {[...index.words.keys()]
              .filter((w) => w !== word)
              .map((w) => (
                <option key={w}>{w}</option>
              ))}
          </select>
        </label>
      )}
      {peer && (
        <div className="lex-pair">
          {[entry, peer].map((w) => (
            <section key={w.word}>
              <button onClick={() => open(w.word)}>{w.word}</button>
              {w.cards.map((c) => (
                <p key={c.id}>{c.meaning}</p>
              ))}
            </section>
          ))}
        </div>
      )}
      <button
        className="lex-danger"
        disabled={locked}
        onClick={() => remove('Delete “' + word + '” and all its reviews?', { type: 'word', word })}
      >
        Delete word
      </button>
    </article>
  );
}

export default function Library({ store, index, selected, select, draft, edit, filter, scope, remove }) {
  const [q, search] = useState('');
  const [sort, order] = useState('Recent');
  const list = [...index.words.values()].filter(
    (w) =>
      matches(w, q) &&
      {
        All: true,
        Inbox: !w.cards.length,
        Due: w.cards.some((c) => c.dueNow),
        New: w.cards.some((c) => c.fresh),
        Difficult: w.cards.some((c) => c.difficult),
      }[filter],
  );
  if (sort === 'A–Z') list.sort((a, b) => a.word.localeCompare(b.word));
  if (sort === 'Most looked up') list.sort((a, b) => b.hits - a.hits);
  const entry = index.words.get(selected);
  function open(w) {
    scope('All');
    search('');
    select(w);
    edit(null);
  }
  return (
    <div className={'lex-library' + (draft || entry ? ' is-open' : '')}>
      <aside className="lex-paper">
        <input
          type="search"
          aria-label="Search library"
          placeholder="Search words, meanings, sources…"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            select('');
          }}
        />
        <div className="lex-row">
          <select
            aria-label="Filter"
            value={filter}
            onChange={(e) => {
              scope(e.target.value);
              select('');
            }}
          >
            {['All', 'Inbox', 'Due', 'New', 'Difficult'].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <select aria-label="Sort" value={sort} onChange={(e) => order(e.target.value)}>
            {['Recent', 'A–Z', 'Most looked up'].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </div>
        <small>
          {list.length} of {index.words.size} words
        </small>
        <div className="lex-list">
          {list.map((w) => (
            <button key={w.word} disabled={!!draft} aria-current={w === entry} onClick={() => select(w.word)}>
              <b>{w.word}</b>
              <small>
                {!w.cards.length ? 'Inbox' : w.cards.some((c) => c.dueNow) ? 'Due' : w.cards.length + ' def.'}
              </small>
              <span>{w.cards[0]?.meaning || w.sources[0]?.sentence || 'Add a meaning'}</span>
            </button>
          ))}
          {!list.length && (
            <p>
              {index.words.size
                ? 'No matches. Try a different filter.'
                : 'Look up a word in Viewer or add one here.'}
            </p>
          )}
        </div>
      </aside>
      {draft ? (
        <Editor
          draft={draft}
          entry={index.words.get(draft.word)}
          store={store}
          cancel={() => edit(null)}
          done={open}
        />
      ) : entry ? (
        <Detail key={selected} {...{ entry, index, store, edit, open, remove }} back={() => select('')} />
      ) : (
        <section className="lex-paper lex-placeholder">
          <h2>{list.length ? 'Choose a word' : 'Your library'}</h2>
          <p>Keep each meaning with the sentence where you found it.</p>
          <button className="lex-primary" disabled={store.offline} onClick={() => edit({})}>
            Add a word
          </button>
        </section>
      )}
    </div>
  );
}
