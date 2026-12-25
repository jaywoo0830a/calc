import 'katex/dist/katex.min.css';
import { renderMathText } from '../lib/mathText.js';
import { sourceOf, when } from './model.js';
export function MathNote({ children }) {
  return <span className="kn-math" dangerouslySetInnerHTML={{ __html: renderMathText(children || '') }} />;
}
export function Note({ item: n, source }) {
  return (
    <div className="kn-note">
      {n.summary && (
        <p>
          <MathNote>{n.summary}</MathNote>
        </p>
      )}
      {['intuition', 'formula', 'example', 'boundary', 'quote'].map(
        (key) =>
          n[key] && (
            <div key={key}>
              <small>{{ boundary: 'Where it breaks down', quote: 'Excerpt' }[key] || key}</small>
              <MathNote>{key === 'formula' && !n[key].includes('$') ? '$' + n[key] + '$' : n[key]}</MathNote>
            </div>
          ),
      )}
      {source && sourceOf(n) && (
        <button onClick={() => source(n)}>
          ↗ {n.filePath.split('/').pop()}
          {!n.ref && ' · p. ' + n.pageNumber}
        </button>
      )}
    </div>
  );
}
export function Status({ card }) {
  return (
    <small>
      {card ? card.rating + ' · ' + (Date.parse(card.due) <= Date.now() ? 'Due now' : when(card.due)) : 'New'}
    </small>
  );
}
export function Empty({ edit }) {
  return (
    <section className="kn-card kn-empty">
      <h2>Start with one idea</h2>
      <p>Write it in your own words or capture a passage in the viewer.</p>
      <button className="primary" onClick={() => edit('concept')}>
        Create first concept
      </button>
    </section>
  );
}
export function Activities({ m, edit, study }) {
  return (
    <div className="kn-grid">
      {[
        [
          'Bridge',
          'Find a link between two ideas.',
          m.nodes.length >= 2,
          () => edit('bridge'),
          'M5 20 Q20 -5 35 20',
        ],
        [
          'Contrast',
          'Explain where two ideas differ.',
          m.nodes.length >= 2,
          () => edit('contrast'),
          'M8 4 L8 25 M32 4 L32 25 M13 15 H27',
        ],
        [
          'Rebuild',
          'Draw connections from memory.',
          m.linked.length,
          () => study(null, m.linked[0].id),
          'M6 22 L20 6 L34 22 Z',
        ],
      ].map(([title, hint, active, run, path]) => (
        <button className="kn-card kn-activity" key={title} disabled={!active} onClick={run}>
          <svg viewBox="0 0 40 30" width="40" aria-hidden="true">
            <path d={path} fill="none" stroke="currentColor" strokeWidth="1.4" />
            {(title === 'Rebuild'
              ? [
                  [6, 22],
                  [20, 6],
                  [34, 22],
                ]
              : title === 'Bridge'
                ? [
                    [5, 20],
                    [35, 20],
                  ]
                : [
                    [8, 15],
                    [32, 15],
                  ]
            ).map(([cx, cy]) => (
              <circle key={cx} cx={cx} cy={cy} r="3.4" fill="currentColor" />
            ))}
          </svg>
          <strong>
            {title} <span>↗</span>
          </strong>
          <span>
            {active ? hint : title === 'Rebuild' ? 'Connect two concepts to begin.' : 'Add two concepts to begin.'}
          </span>
        </button>
      ))}
    </div>
  );
}
