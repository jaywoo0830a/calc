import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { locateProblem } from '../hooks/useProblemJump.js';
import { normalized, results, wrongs } from './model.js';

export const Reader = createContext(null);
export function PageState({ page, count, setTool, goToPage }) {
  const { setPage, reader } = useContext(Reader);
  useLayoutEffect(() => {
    reader.current = { goToPage, setTool };
    setPage({ page, count });
    return () => {
      reader.current = null;
    };
  }, [page, count, setPage, reader, goToPage, setTool]);
  return null;
}
function Badge({ p, left, top, active }) {
  const { inspect } = useContext(Reader);
  return (
    <button
      type="button"
      className={'ex-badge is-' + p.status + (active ? ' is-focused' : '')}
      style={{ left, top }}
      aria-label={results[p.status][1] + ' · ' + p.text.slice(0, 100)}
      title={p.text.slice(0, 200)}
      onClick={(e) => {
        e.stopPropagation();
        inspect(p.id);
      }}
    >
      {p.saved && p.status === 'untried' ? '★' : results[p.status][0]}
      {wrongs(p) > 1 && <sup>{wrongs(p)}</sup>}
    </button>
  );
}
function boxStyle(r) {
  return { left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' };
}
function preview(canvas, r) {
  if (!canvas?.width) return;
  const c = document.createElement('canvas');
  const w = canvas.width * r.w,
    h = canvas.height * r.h,
    scale = Math.min(1, 400 / Math.max(w, h));
  c.width = Math.max(1, w * scale);
  c.height = Math.max(1, h * scale);
  try {
    c.getContext('2d').drawImage(canvas, canvas.width * r.x, canvas.height * r.y, w, h, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', 0.74);
    if (data.length < 90000) return data;
  } catch {
    return;
  }
}
function Draw({ page }) {
  const { area, reader } = useContext(Reader);
  const [rect, draw] = useState(null);
  const start = useRef(null);
  function region(e) {
    const { x, y } = start.current;
    return normalized(
      {
        left: Math.min(x, e.clientX),
        right: Math.max(x, e.clientX),
        top: Math.min(y, e.clientY),
        bottom: Math.max(y, e.clientY),
      },
      e.currentTarget.getBoundingClientRect(),
    );
  }
  return (
    <div
      className="ex-draw"
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (start.current && e.isPrimary) draw(region(e));
      }}
      onPointerCancel={() => {
        start.current = null;
        draw(null);
      }}
      onPointerUp={(e) => {
        if (!start.current || !e.isPrimary) return;
        const r = region(e);
        start.current = null;
        draw(null);
        if (r.w < 0.015 || r.h < 0.008) return;
        const canvas = e.currentTarget.parentElement.querySelector('canvas');
        area({ page, kind: 'area', rects: [r], preview: preview(canvas, r) });
        reader.current?.setTool(null);
      }}
    >
      {rect ? <i style={boxStyle(rect)} /> : <span>Drag around a problem</span>}
    </div>
  );
}
export function PdfMarkers({ page, drawing }) {
  const { visible, focus, review } = useContext(Reader);
  const target = useRef();
  useEffect(() => {
    if (!focus) return;
    const targetElement = target.current;
    if (!targetElement) return;
    const scroll = () => targetElement.scrollIntoView({ block: 'center', inline: 'nearest' });
    const observer = new ResizeObserver(scroll);
    observer.observe(targetElement.parentElement);
    return () => observer.disconnect();
  }, [focus, page, visible]);
  const rows = visible.filter((p) => p.page === page).sort((a, b) => a.offset - b.offset);
  let prev = -1;
  return (
    <>
      {rows.map((p) => {
        const r = p.rects[0],
          active = focus === p.id;
        const top = Math.max(r.y, prev + 0.035);
        prev = top;
        return (
          <div className="ex-layer" key={p.id}>
            {active &&
              p.rects.map((box, index) => (
                <i key={index} className="ex-focus" ref={!index ? target : null} style={boxStyle(box)} />
              ))}
            {!review && !drawing && (
              <Badge
                p={p}
                active={active}
                left={r.x > 0.52 ? '0.25rem' : 'calc(100% - 2.2rem)'}
                top={Math.min(0.95, top) * 100 + '%'}
              />
            )}
          </div>
        );
      })}
      {drawing && !review && <Draw page={page} />}
    </>
  );
}
export function MarkdownMarkers() {
  const { visible, previewRef, focus, review } = useContext(Reader);
  const [markers, place] = useState([]);
  useLayoutEffect(() => {
    const host = previewRef.current,
      content = host?.querySelector('.viewer__content');
    if (!content) return;
    let frame;
    function measure() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = host.getBoundingClientRect(),
          paper = content.getBoundingClientRect();
        const left = Math.max(0, paper.left - box.left - 39);
        const points = [];
        for (const p of visible) {
          const hit = locateProblem(content, p);
          if (!hit) continue;
          const r = hit.range.getBoundingClientRect();
          points.push({
            p,
            top: r.top - box.top + host.scrollTop,
            left,
            percent: (r.top - box.top + host.scrollTop) / host.scrollHeight,
          });
        }
        let last = -30;
        for (const point of points.sort((a, b) => a.top - b.top)) {
          point.top = Math.max(last + 28, point.top);
          last = point.top;
        }
        place(points);
      });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    observer.observe(host);
    measure();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [visible, previewRef]);
  if (review) return null;
  return (
    <>
      {markers.map(({ p, left, top }) => (
        <Badge key={p.id} {...{ p, left, top }} active={focus === p.id} />
      ))}
      <Rail points={markers} />
    </>
  );
}
export function Rail({ points }) {
  const { visible, open, count, review, panel } = useContext(Reader);
  if (review || panel) return null;
  const list = points || visible.map((p) => ({ p, percent: (p.page - 0.5) / Math.max(count, 1) }));
  return (
    <div className="ex-rail">
      {list
        .filter(({ p }) => ['wrong', 'unsure'].includes(p.status))
        .map(({ p, percent }) => (
          <button
            key={p.id}
            className={'is-' + p.status}
            title={p.text}
            aria-label={'Jump to ' + p.text.slice(0, 80)}
            style={{ top: Math.min(99, percent * 100) + '%' }}
            onClick={() => open(p)}
          />
        ))}
    </div>
  );
}
