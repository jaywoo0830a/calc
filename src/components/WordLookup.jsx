import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useFullscreenPortal } from '../lib/fullscreenPortal.js';
import { isCandidate } from '../lib/dictionary.js';
import { api } from '../lib/api.js';
import { Dictionary, Speak } from '../vocab/Dictionary.jsx';
import { offlineMeanings } from '../vocab/useLibrary.js';
import { normalize } from '../vocab/model.js';

export default function WordLookup() {
  const [entry, set] = useState(null);
  const seq = useRef(0);
  const portal = useFullscreenPortal();
  const navigate = useNavigate();
  function close() {
    seq.current++;
    set(null);
  }
  function open({ text, rect, source }) {
    if (!isCandidate(text) || !rect) return;
    const word = normalize(text),
      id = ++seq.current;
    const x = Math.max(8, Math.min((rect.left + rect.right) / 2 - 176, innerWidth - 360));
    const y = Math.max(8, Math.min(rect.top > 390 ? rect.top - 382 : rect.bottom + 8, innerHeight - 384));
    set({ word, text, source, rect, x, y });
    api
      .lookupWord(word, source)
      .then((meanings) => {
        if (seq.current !== id) return;
        set((e) => ({ ...e, meanings }));
        window.dispatchEvent(new Event('vocabulary:changed'));
      })
      .catch(() => {
        if (seq.current === id) set((e) => ({ ...e, error: true, meanings: offlineMeanings(word) }));
      });
  }
  useEffect(() => {
    const show = (e) => open(e.detail);
    const escape = (e) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('wordlookup:open', show);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('wordlookup:open', show);
      window.removeEventListener('keydown', escape);
    };
  }, []);
  if (!entry || !portal) return null;
  const { word, meanings, x, y, error } = entry;
  return createPortal(
    <section className="word-lookup" style={{ left: x, top: y }} role="dialog" aria-label={'Dictionary: ' + word}>
      <header>
        <strong>{word}</strong>
        <Speak word={word} />
        <button aria-label="Close dictionary" onClick={close}>
          ×
        </button>
      </header>
      <div className="word-lookup__body">
        {meanings?.map((m, i) => (
          <p key={i}>
            {m.topic && <i>{m.topic} · </i>}
            {m.meaning}
          </p>
        ))}
        {meanings && !meanings.length && <Dictionary key={word} word={word} />}
      </div>
      <footer>
        {error ? (
          <span role="alert">
            Not saved. <button onClick={() => open(entry)}>Retry</button>
          </span>
        ) : (
          <span>{meanings ? 'Saved to library' : 'Saving…'}</span>
        )}
        <button
          disabled={!meanings && !error}
          onClick={() => {
            close();
            navigate('/vocab', { state: { word } });
          }}
        >
          Open Vocab →
        </button>
      </footer>
    </section>,
    portal,
  );
}
