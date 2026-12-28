import { useLayoutEffect, useRef, useState } from 'react';

export default function FormulaDialog({ source, dismiss }) {
  const dialog = useRef(null);
  const viewport = useRef(null);
  const sheet = useRef(null);
  const previousZoom = useRef(1);
  const pointers = useRef(new Map());
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(1);
  const limit = (value) => Math.min(4, Math.max(Math.min(0.5, fit), value));

  useLayoutEffect(() => {
    const modal = dialog.current,
      view = viewport.current,
      paper = sheet.current;
    const copy = source.cloneNode(true);
    copy.style.fontSize = getComputedStyle(source).fontSize;
    paper.replaceChildren(copy);
    modal.showModal();
    // A short formula should look larger immediately. Keep wide ones pannable.
    const { width, height } = copy.getBoundingClientRect();
    const initial = Math.min(2, (view.clientWidth - 34) / width, (view.clientHeight - 34) / height);
    if (initial > 1) setZoom(initial);
    const measure = () => {
      const width =
        (copy.getBoundingClientRect().width * parseFloat(getComputedStyle(source).fontSize)) /
        parseFloat(copy.style.fontSize);
      if (width) setFit(Math.min(1, Math.max(1, view.clientWidth - 34) / width));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    observer.observe(paper);
    return () => {
      observer.disconnect();
      modal.close();
    };
  }, [source]);

  useLayoutEffect(() => {
    const paper = sheet.current,
      view = viewport.current;
    const ratio = zoom / previousZoom.current;
    const x = (view.scrollLeft + view.clientWidth / 2) * ratio - view.clientWidth / 2;
    const y = (view.scrollTop + view.clientHeight / 2) * ratio - view.clientHeight / 2;
    const base = parseFloat(getComputedStyle(source).fontSize);
    paper.firstChild.style.fontSize = base * zoom + 'px';
    view.scrollTo({ left: x, top: y, behavior: 'instant' });
    previousZoom.current = zoom;
  }, [zoom, source]);

  function move(e) {
    const points = pointers.current;
    const old = points.get(e.pointerId);
    if (!old) return;
    const other = [...points.values()].find((p) => p !== old);
    const x = e.clientX,
      y = e.clientY;
    if (other) {
      const distance = Math.hypot(old.x - other.x, old.y - other.y);
      if (distance > 0) {
        const factor = Math.hypot(x - other.x, y - other.y) / distance;
        setZoom((z) => limit(z * factor));
      }
    } else {
      viewport.current.scrollBy(old.x - x, old.y - y);
    }
    points.set(e.pointerId, { x, y });
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Formula"
      className="formula-dialog"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <strong>Formula</strong>
        <button aria-label="Close formula" onClick={dismiss}>
          ×
        </button>
      </header>
      <div
        ref={viewport}
        className="formula-dialog__view"
        tabIndex={0}
        aria-label="Formula preview"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={move}
        onLostPointerCapture={(e) => pointers.current.delete(e.pointerId)}
      >
        <div ref={sheet} className="formula-dialog__sheet" />
      </div>
      <footer>
        <button aria-label="Zoom out" disabled={zoom <= limit(0)} onClick={() => setZoom(limit(zoom - 0.25))}>
          −
        </button>
        <output>{Math.round(zoom * 100)}%</output>
        <button aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(limit(zoom + 0.25))}>
          +
        </button>
        <button onClick={() => setZoom(fit)}>Fit</button>
        <button onClick={() => setZoom(1)}>Reset</button>
      </footer>
    </dialog>
  );
}
