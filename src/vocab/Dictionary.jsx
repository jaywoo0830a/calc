import { useEffect, useState } from 'react';
import { lookupDefinition } from '../lib/dictionary.js';

const cache = new Map();
export function Speak({ word }) {
  const [failed, fail] = useState(false);
  if (!window.speechSynthesis) return null;
  return (
    <button
      type="button"
      aria-label={'Pronounce ' + word}
      title="Pronounce"
      onClick={() => {
        const voice = new SpeechSynthesisUtterance(word);
        voice.lang = 'en-US';
        voice.onerror = () => fail(true);
        voice.onend = () => fail(false);
        speechSynthesis.cancel();
        speechSynthesis.speak(voice);
      }}
    >
      {failed ? 'Voice unavailable' : 'Listen'}
    </button>
  );
}
export function Dictionary({ word, choose }) {
  const [result, set] = useState(null);
  const [tries, retry] = useState(0);
  useEffect(() => {
    let active = true;
    set(null);
    if (cache.has(word)) {
      set(cache.get(word));
      return;
    }
    lookupDefinition(word).then((data) => {
      if (data.meanings) {
        if (cache.size >= 150) cache.delete(cache.keys().next().value);
        cache.set(word, data);
      }
      if (active) set(data);
    });
    return () => {
      active = false;
    };
  }, [word, tries]);
  if (!result) return <p role="status">Looking up…</p>;
  if (result.error)
    return (
      <p>
        Dictionary unavailable. <button onClick={() => retry(tries + 1)}>Retry lookup</button>
      </p>
    );
  if (result.notFound) return <p>No dictionary entry found. You can add a meaning of your own.</p>;
  return (
    <div className="lex-dict">
      {result.meanings.map((m, i) => (
        <div key={i}>
          <i>{m.partOfSpeech}</i>
          <ol>
            {m.definitions.map((d, j) => (
              <li key={j}>
                {d.definition}
                {d.example && <small>{d.example}</small>}
                {choose && (
                  <button onClick={() => choose({ meaning: d.definition, example: d.example })}>
                    Use definition
                  </button>
                )}
              </li>
            ))}
          </ol>
        </div>
      ))}
      <a
        href={'https://en.wiktionary.org/wiki/' + encodeURIComponent(word) + '#English'}
        target="_blank"
        rel="noreferrer"
      >
        Wiktionary ↗
      </a>
    </div>
  );
}
