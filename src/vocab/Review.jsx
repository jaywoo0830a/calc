import { useRef, useState } from 'react';
import { question, ratings, normalize, modes } from './model.js';
import { Speak } from './Dictionary.jsx';

export function Setup({ index, start }) {
  const [mode, choose] = useState('Meaning');
  const [pool, scope] = useState('Scheduled');
  const list = { Scheduled: [...index.due, ...index.fresh], Difficult: index.difficult, All: index.cards }[
    pool
  ].filter((c) => !c.waiting && question(c, mode));
  return (
    <section className="lex-paper lex-setup">
      <p className="lex-kicker">Practice</p>
      <h2>Choose a prompt</h2>
      <div className="lex-picks">
        {modes.map((m) => (
          <button key={m} aria-pressed={m === mode} onClick={() => choose(m)}>
            <b>{m}</b>
            <small>
              {
                {
                  Meaning: 'Recall a definition',
                  Word: 'Type the term',
                  Cloze: 'Fill in the blank',
                  Context: 'Explain it in context',
                }[m]
              }
            </small>
          </button>
        ))}
      </div>
      <label>
        Review set
        <select value={pool} onChange={(e) => scope(e.target.value)}>
          <option value="Scheduled">Due and new</option>
          <option>Difficult</option>
          <option value="All">All meanings</option>
        </select>
      </label>
      <p>
        {mode === 'Cloze'
          ? 'Only examples containing the exact term are included.'
          : mode === 'Context'
            ? 'Uses linked sentences or your examples.'
            : 'Each meaning has its own schedule.'}{' '}
        {pool !== 'Scheduled' && 'Extra practice also updates your schedule.'}
      </p>
      <button
        className="lex-primary"
        disabled={!list.length}
        onClick={() => start(list, mode, pool !== 'Scheduled')}
      >
        {list.length ? 'Start review · ' + Math.min(10, list.length) : 'No matching cards'}
      </button>
    </section>
  );
}
export function Session({ session, store, end }) {
  const [at, step] = useState(0);
  const [input, type] = useState('');
  const [revealed, reveal] = useState(false);
  const [answers, record] = useState([]);
  const request = useRef(null);
  const { list, mode } = session;
  const card = list[at];
  if (!card)
    return (
      <section className="lex-paper lex-recall">
        <p className="lex-kicker">Session complete</p>
        <h2>{answers.length} meanings reviewed</h2>
        <p>
          {answers.filter((a) => a === 'Again').length} again · {answers.filter((a) => a === 'Hard').length} hard ·{' '}
          {answers.filter((a) => a === 'Good' || a === 'Easy').length} good or easy
        </p>
        <button className="lex-primary" onClick={end}>
          Back to Today
        </button>
      </section>
    );
  const q = question(card, mode);
  const correct = q.typed ? normalize(input) === normalize(card.word) : null;
  async function grade(rating) {
    if (store.busy) return;
    request.current ??= { requestId: crypto.randomUUID(), reviewed: Date.now() };
    const saved = await store.save({
      action: 'review',
      ...request.current,
      id: card.id,
      version: card.version,
      mode,
      rating,
      correct,
    });
    if (!saved) return;
    record([...answers, rating]);
    request.current = null;
    type('');
    reveal(false);
    step(at + 1);
  }
  return (
    <section className="lex-paper lex-recall">
      <header>
        <span className="lex-kicker">
          {mode} · {at + 1} / {list.length}
        </span>
        <button disabled={store.busy} onClick={end}>
          End session
        </button>
      </header>
      <progress value={at} max={list.length} />
      <small>
        {card.topic || 'Vocabulary'} ·{' '}
        {
          {
            Meaning: 'What does this mean?',
            Word: 'Which word fits?',
            Cloze: 'Complete the sentence',
            Context: 'What does “' + card.word + '” mean here?',
          }[mode]
        }
      </small>
      <h2>{q.prompt}</h2>
      {mode === 'Meaning' && (card.context || card.example) && (
        <blockquote>{card.context?.sentence || card.example}</blockquote>
      )}
      {!revealed ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            reveal(true);
          }}
        >
          {q.typed && (
            <input
              autoFocus
              aria-label="Answer"
              value={input}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              placeholder="Type the word…"
              onChange={(e) => type(e.target.value)}
            />
          )}
          <button className="lex-primary">{q.typed && input ? 'Check answer' : 'Reveal answer'}</button>
        </form>
      ) : (
        <div aria-live="polite">
          {q.typed && <p>{correct ? 'Correct' : input ? 'Your answer: ' + input : 'Skipped'}</p>}
          <h3>
            {q.answer} <Speak word={card.word} />
          </h3>
          {mode === 'Cloze' && <p>{card.meaning}</p>}
          {mode !== 'Meaning' && (card.context || card.example) && (
            <blockquote>{card.context?.sentence || card.example}</blockquote>
          )}
          <p>How well did you recall it?</p>
          <div className="lex-ratings">
            {ratings.map((r) => (
              <button key={r} disabled={store.busy} onClick={() => grade(r)}>
                {r}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
