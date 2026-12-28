import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { readFormula } from './formulaReader.js';

export default function FormulaActions({ box, dismiss, expand }) {
  const panel = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const math = box.querySelector('.katex-mathml math');
  const tex = math?.querySelector('annotation')?.textContent ?? box.querySelector('.katex-error')?.textContent;
  const canSpeak = math && window.speechSynthesis && window.SpeechSynthesisUtterance;

  useLayoutEffect(() => {
    const menu = panel.current;
    function place() {
      const rect = box.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) return dismiss();
      const center = (Math.max(0, rect.left) + Math.min(innerWidth, rect.right)) / 2;
      const x = center - menu.offsetWidth / 2;
      const above = rect.top - menu.offsetHeight - 8;
      menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
      const y = above >= 8 ? above : rect.bottom + 8;
      menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
    }
    function outside(event) {
      if (!menu.contains(event.target) && !box.contains(event.target)) dismiss();
    }
    box.setAttribute('aria-expanded', 'true');
    place();
    menu.querySelector('button').focus({ preventScroll: true });
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    return () => {
      box.removeAttribute('aria-expanded');
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, true);
    };
  }, [box, dismiss]);

  useLayoutEffect(() => {
    if (!playing) return;
    box.dataset.playing = '';
    const stop = readFormula(math, (ok) => {
      setPlaying(false);
      if (!ok) window.alert('Could not read this formula. Check that an English voice is available.');
    });
    return () => {
      box.removeAttribute('data-playing');
      stop();
    };
  }, [box, math, playing]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(tex);
      setCopied(true);
    } catch {
      window.prompt('Copy LaTeX', tex);
    }
  }

  return createPortal(
    <div
      ref={panel}
      className="formula-actions"
      role="dialog"
      aria-label="Formula actions"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          dismiss();
          box.focus({ preventScroll: true });
        }
      }}
    >
      {canSpeak && (
        <button type="button" aria-pressed={playing} onClick={() => setPlaying(!playing)}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            {playing ? <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" /> :
              <path d="M11 4 5 9H2v6h3l6 5zM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14" />}
          </svg>
          {playing ? 'Stop' : 'Listen'}
        </button>
      )}
      <button type="button" onClick={expand}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6" /></svg>
        Expand
      </button>
      {tex && (
        <button type="button" onClick={copy} aria-live="polite">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <rect x="8" y="8" width="12" height="13" rx="2" /><path d="M15 5V3H4v13h1" />
          </svg>
          {copied ? 'Copied' : 'Copy LaTeX'}
        </button>
      )}
    </div>,
    document.fullscreenElement || document.body,
  );
}
