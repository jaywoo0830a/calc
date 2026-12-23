import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export function readSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem('viewer_state'));
    if (
      typeof saved?.zipId === 'string' &&
      saved.zipId &&
      typeof saved.selectedPath === 'string' &&
      saved.selectedPath
    )
      return saved;
  } catch {
    /* Storage may be disabled or contain a partial session. */
  }
  return {};
}

export function positionKey(id, path) {
  return id + '|' + path;
}

export default function useReadingSession(view, previewRef) {
  const [saved] = useState(readSession);
  const [readability, setReadability] = useState(
    Number.isInteger(saved.readability) && saved.readability >= 0 && saved.readability <= 5
      ? saved.readability
      : 0,
  );
  const scrollPositions = useRef({ ...saved.scrollPositions });
  const pdfState = useRef({ ...saved.pdfState });
  const { zipId, fileName, selectedPath, pdfUrl, hash, jump } = view;
  const key = positionKey(zipId, selectedPath);

  // Restore before the problem highlighter runs. Explicit anchors take priority.
  useLayoutEffect(() => {
    const el = previewRef.current;
    if (!selectedPath || !el || pdfUrl || jump) return;
    // Late image sizing must not shift the saved offset via browser scroll anchoring.
    const savedTop = scrollPositions.current[key] || 0;
    el.scrollTop = savedTop;
    if (savedTop && !hash) {
      const previous = el.style.overflowAnchor;
      el.style.overflowAnchor = 'none';
      const frame = requestAnimationFrame(() => {
        el.scrollTop = savedTop;
        el.style.overflowAnchor = previous;
      });
      return () => {
        cancelAnimationFrame(frame);
        el.style.overflowAnchor = previous;
      };
    }
    if (!hash) return;
    const frame = requestAnimationFrame(() =>
      document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [view, previewRef, key, selectedPath, pdfUrl, jump, hash]);

  useEffect(() => {
    if (!selectedPath) return;
    const el = previewRef.current;
    let timer;
    function persist() {
      try {
        sessionStorage.setItem(
          'viewer_state',
          JSON.stringify({
            zipId,
            fileName,
            selectedPath,
            readability,
            scrollPositions: scrollPositions.current,
            pdfState: pdfState.current,
          }),
        );
      } catch {
        /* Keep in-memory positions when session storage is unavailable. */
      }
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(persist, 400);
    }
    function onScroll() {
      scrollPositions.current[key] = el.scrollTop;
      schedule();
    }
    function onPage({ detail }) {
      if (detail?.path !== selectedPath || !detail.page) return;
      pdfState.current[key] = { page: detail.page, scrollTop: detail.scrollTop || 0 };
      schedule();
    }
    persist();
    if (pdfUrl) window.addEventListener('viewer:pdf-page', onPage);
    else el?.addEventListener('scroll', onScroll);
    return () => {
      window.removeEventListener('viewer:pdf-page', onPage);
      el?.removeEventListener('scroll', onScroll);
      clearTimeout(timer);
      persist();
    };
  }, [zipId, fileName, selectedPath, readability, key, pdfUrl, previewRef]);
  return { saved, readability, setReadability, pdfState };
}
