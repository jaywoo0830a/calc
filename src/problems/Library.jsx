import { useState } from 'react';
import { weeklyHistory, select, stats, stamp, results, source, shuffle, isDue, wrongs } from './model.js';
import { linksFor } from './Controls.jsx';
function Insights({ list, knowledge, start }) {
  const events = list.flatMap((p) => p.history).sort((a, b) => b.at.localeCompare(a.at));
  const causes = new Map(),
    weak = new Map();
  for (const a of events)
    if (a.status === 'wrong') {
      const key = a.reason || 'Unclassified';
      causes.set(key, (causes.get(key) || 0) + 1);
    }
  for (const p of list.filter((p) => p.status === 'wrong' || p.status === 'unsure'))
    for (const l of linksFor(knowledge, p.id)) {
      if (!weak.has(l.subject)) weak.set(l.subject, { ...l, items: [] });
      weak.get(l.subject).items.push(p);
    }
  const recent = stats(events.slice(0, 10));
  const weeks = weeklyHistory(events);
  const peak = Math.max(1, ...weeks.map((w) => w.total));
  const totals = stats(events);
  return (
    <aside className="ex-insights">
      <h3>Attempt accuracy</h3>
      <strong>{totals.accuracy}</strong>
      <p>
        {events.length} attempts · {totals.unsure} unsure
      </p>
      <small>Correct ÷ (correct + wrong). Unsure and untried items are excluded.</small>
      <h3>Weekly practice</h3>
      <div className="ex-weeks" role="list">
        {weeks.map((w, i) => {
          const label =
            w.start.toLocaleDateString('en', { month: 'short', day: 'numeric' }) +
            ' · ' +
            w.total +
            ' attempts · ' +
            w.accuracy +
            ' correct';
          return (
            <div role="listitem" aria-label={label} title={label} key={i}>
              <small>{w.total || ''}</small>
              {['correct', 'unsure', 'wrong'].map((k) => (
                <i className={'is-' + k} key={k} style={{ height: (w[k] * 76) / peak + '%' }} />
              ))}
            </div>
          );
        })}
      </div>
      <div className="ex-line">
        <small>{weeks[0].start.toLocaleDateString('en', { month: 'short', day: 'numeric' })}</small>
        <small>This week</small>
      </div>
      <h3>Recent attempts</h3>
      <div className="ex-trend">
        {events
          .slice(0, 20)
          .reverse()
          .map((a) => (
            <span key={a.id} title={stamp(a.at) + ' · ' + a.status} className={'is-' + a.status}>
              {results[a.status][0]}
            </span>
          ))}
      </div>
      <p>
        Last 10 · {recent.accuracy}
        <br />
        Previous 10 · {stats(events.slice(10, 20)).accuracy}
      </p>
      <h3>Error reasons</h3>
      {!causes.size && <small>Record a reason after a wrong answer.</small>}
      {[...causes]
        .sort((a, b) => b[1] - a[1])
        .map(([reason, count]) => (
          <div className="ex-cause" key={reason}>
            <span>{reason}</span>
            <meter value={count} max={totals.wrong} />
            {count}
          </div>
        ))}
      <h3>Concepts to revisit</h3>
      {!weak.size && <small>Link a wrong or unsure problem to a concept to practice it here.</small>}
      {[...weak.values()]
        .sort((a, b) => b.items.length - a.items.length)
        .map((l) => (
          <button key={l.subject} onClick={() => start(l.items)}>
            {l.label} · {l.items.length} →
          </button>
        ))}
    </aside>
  );
}
export default function Library({ store, start, open, filters, setFilters, context, visibility, setVisibility }) {
  const { items, now, show, loading, knowledge } = store;
  const { filter = 'All', sort = 'Document', query = '', scope = 'Document', doc = '' } = filters;
  const update = (patch) => setFilters({ ...filters, ...patch });
  const scopes = [
    ...(context?.pdf ? ['Page'] : []),
    ...(context?.doc_path ? ['Document'] : []),
    ...(context?.archiveId ? ['Archive'] : []),
    'All archives',
  ];
  const docs = new Map(
    items.map((p) => [
      JSON.stringify([p.archiveId, p.doc_path]),
      [p.archiveName, p.doc_path].filter(Boolean).join(' · '),
    ]),
  );
  const pool = doc ? items.filter((p) => JSON.stringify([p.archiveId, p.doc_path]) === doc) : items;
  const base = select(pool, {
    ...context,
    scope: scopes.includes(scope) ? scope : 'All archives',
    query,
    sort,
    now,
  });
  const list = select(base, { filter, sort, now });
  const due = base.filter((p) => isDue(p, now));
  const totals = stats(base);
  return (
    <>
      <section className="ex-overview">
        <div>
          <small>Review queue</small>
          <h2>{due.length} due now</h2>
        </div>
        <button
          className="ex-primary"
          disabled={!due.length}
          onClick={() => start(select(due, { sort: 'Due first' }))}
        >
          Review due →
        </button>
        <div className="ex-counts">
          {[
            ['All', base.length],
            ['Correct', totals.correct],
            ['Wrong', totals.wrong],
            ['Unsure', totals.unsure],
          ].map(([name, n]) => (
            <button key={name} aria-pressed={filter === name} onClick={() => update({ filter: name })}>
              <b>{n}</b>
              {name}
            </button>
          ))}
        </div>
      </section>
      <div className={context ? '' : 'ex-columns'}>
        <section className="ex-library">
          <div className="ex-flex ex-tools">
            <input
              aria-label="Search problems"
              type="search"
              placeholder="Search problems, notes or files…"
              value={query}
              onChange={(e) => update({ query: e.target.value })}
            />
            {context ? (
              <select
                aria-label="Scope"
                value={scopes.includes(scope) ? scope : 'All archives'}
                onChange={(e) => update({ scope: e.target.value })}
              >
                {scopes.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            ) : (
              <select aria-label="Document" value={doc} onChange={(e) => update({ doc: e.target.value })}>
                <option value="">All documents</option>
                {[...docs].map(([key, name]) => (
                  <option value={key} key={key}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="ex-tabs" role="group" aria-label="Problem filter">
            {['All', 'Wrong', 'Unsure', 'Due', 'Repeated', 'Saved', 'Correct', 'Untried'].map((x) => (
              <button aria-pressed={x === filter} key={x} onClick={() => update({ filter: x })}>
                {x}
              </button>
            ))}
          </div>
          <div className="ex-flex ex-tools">
            <label>
              Sort
              <select aria-label="Sort" value={sort} onChange={(e) => update({ sort: e.target.value })}>
                {['Document', 'Most mistakes', 'Recent', 'Due first', 'Lowest accuracy'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {context && (
              <label>
                Markers
                <select aria-label="Markers" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                  {['All', 'Mistakes', 'Hidden'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {filter === 'Repeated' && <small>Two or more wrong attempts, including problems solved later.</small>}
          <div className="ex-line">
            <small>
              {list.length} {list.length === 1 ? 'problem' : 'problems'}
            </small>
            <div>
              <button disabled={!list.length} onClick={() => start(shuffle(list))}>
                Shuffle
              </button>
              <button className="ex-primary" disabled={!list.length} onClick={() => start(list)}>
                Review →
              </button>
            </div>
          </div>
          {loading && <p role="status">Loading problems…</p>}
          {!loading &&
            !list.length &&
            (!items.length ? (
              <div className="ex-empty">
                <h2>Save your first problem</h2>
                <p>
                  Select a passage in the viewer. On a scanned PDF, choose Problem and drag around the question.
                </p>
                <p>✓ Correct　✗ Wrong　? Unsure　☆ Save for later</p>
                {!context && (
                  <button className="ex-primary" onClick={() => open()}>
                    Open viewer →
                  </button>
                )}
              </div>
            ) : (
              <p>
                No matching problems.{' '}
                <button onClick={() => setFilters({ scope: 'All archives' })}>Clear filters</button>
              </p>
            ))}
          {list.map((p) => (
            <article className="ex-row" key={p.id}>
              <button className="ex-main" onClick={() => show(p.id)}>
                <span className={'ex-icon is-' + p.status} aria-label={p.status}>
                  {results[p.status][0]}
                </span>
                <span>
                  <small>
                    {p.saved ? '★ ' : ''}
                    {source(p)}
                  </small>
                  <strong>{p.text}</strong>
                  <small>
                    {p.history.length} {p.history.length === 1 ? 'attempt' : 'attempts'} · {wrongs(p)} wrong
                    {p.due && (isDue(p, now) ? ' · Due now' : ' · ' + stamp(p.due))}
                  </small>
                </span>
                {p.preview && <img src={p.preview} alt="" />}
              </button>
              <button onClick={() => open(p)} aria-label="Open source" title="Open source">
                ↗
              </button>
            </article>
          ))}
        </section>
        {!context && <Insights list={list} knowledge={knowledge} start={start} />}
      </div>
    </>
  );
}
