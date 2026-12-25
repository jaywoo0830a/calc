import { Activities, MathNote, Status } from './Common.jsx';
import { when } from './model.js';
function Illustration() {
  return (
    <svg className="kn-art" viewBox="0 0 400 220" aria-hidden="true">
      <g stroke="currentColor" fill="none" strokeWidth=".8">
        <ellipse cx="204" cy="110" rx="164" ry="64" transform="rotate(-21 204 110)" strokeDasharray="4 5" />
        <circle cx="202" cy="112" r="89" opacity=".25" />
        <path d="M37 96 L106 62 202 112 292 48 365 90M106 62L129 177 202 112 315 161 292 48 M315 161L365 90M129 177L65 146" />
        <path d="M106 62Q222 -2 292 48M129 177Q221 215 315 161" />
      </g>
      {[
        [37, 96, 3],
        [365, 90, 4],
        [65, 146, 3],
        [106, 62, 10],
        [129, 177, 7],
        [292, 48, 8],
        [315, 161, 11],
        [202, 112, 22],
      ].map(([cx, cy, r], i) => (
        <g key={cx} fill={i === 4 || i === 5 ? '#c68b42' : 'currentColor'}>
          <circle cx={cx} cy={cy} r={r * 1.6} opacity=".11" />
          <circle cx={cx} cy={cy} r={r} stroke="#fffaf0" strokeWidth="2" />
        </g>
      ))}
      <path d="M191 112H213M202 101V123" stroke="white" strokeWidth="2" />
    </svg>
  );
}
export default function Today({ m, go, open, edit, study, library }) {
  const empty = !m.nodes.length;
  const links = m.queue.filter((k) => k.startsWith('e:')).length;
  const next = m.cards.size && [...m.cards.values()].sort((a, b) => a.due.localeCompare(b.due))[0].due;
  return (
    <div className="kn-wrap">
      <section className="kn-card kn-hero">
        <div>
          <small>{new Date().toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}</small>
          <h2>{empty ? 'Connect what you learn.' : m.queue.length ? 'Ready for recall' : 'All caught up'}</h2>
          <p>
            {empty
              ? 'Capture an idea in your own words. Connect it to another, then try to explain the link from memory.'
              : m.queue.length
                ? m.due.length +
                  ' due · ' +
                  m.fresh.length +
                  ' new' +
                  (links ? ' · Includes ' + links + (links === 1 ? ' connection' : ' connections') : '')
                : 'Next review · ' + when(next)}
          </p>
          <button
            className="primary"
            onClick={() =>
              empty ? edit('concept') : m.queue.length ? study(m.queue.slice(0, 10)) : go('Explore')
            }
          >
            {empty
              ? 'Create first concept'
              : m.queue.length
                ? 'Start review · ' + Math.min(10, m.queue.length)
                : 'Explore connections'}{' '}
            →
          </button>
        </div>
        <Illustration />
      </section>
      {!empty && (
        <div className="kn-stats">
          {[
            ['Concepts', m.nodes.length, () => library({})],
            ['Connections', m.edges.length, () => library({ kind: 'Connections' })],
            ['Unconnected', m.isolated.length, () => library({ kind: 'Unconnected' })],
            ['Again or hard', m.weak.length, () => study(m.weak)],
            ['Linked to errors', m.wrong.length, () => study(m.wrong)],
          ].map(([label, count, run]) => (
            <button key={label} disabled={!count} onClick={run}>
              <strong>{count}</strong>
              {label}
            </button>
          ))}
        </div>
      )}
      <h3>Practice connections</h3>
      <Activities {...{ m, edit, study }} />
      {!empty && (
        <div className="kn-split">
          <section>
            <h3>Recently edited</h3>
            {[...m.nodes]
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
              .slice(0, 5)
              .map((n) => (
                <button className="kn-row" key={n.id} onClick={() => open(n.id)}>
                  <MathNote>{n.label}</MathNote>
                  <Status card={m.cards.get('n:' + n.id)} />
                </button>
              ))}
          </section>
          <section>
            <h3>Review log</h3>
            {!m.history.length && <p>Your first review will appear here.</p>}
            {m.history.slice(0, 5).map((r) => (
              <button key={r.id} className="kn-row" onClick={() => study([r.subject])}>
                <MathNote>{m.items.get(r.subject)?.label}</MathNote>
                <small>
                  {r.confidence && r.confidence + ' → '}
                  {r.rating} · {when(r.reviewedAt)}
                </small>
              </button>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
