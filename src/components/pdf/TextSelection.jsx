import { useState, useEffect, useCallback, useRef } from 'react';
import { getRangeSelectState } from '../../lib/rangeSelectState.js';
import { saveAnnotation } from '../../lib/storage.js';
import { getPageCanvasRect } from '../../lib/pdfAnnotator.js';
import { HIGHLIGHT_COLORS, UNDERLINE_COLORS } from './palette.js';

export default function TextSelection({ tool, currentPage, filePath, setAnnotations, rangeActive }) {
  const [highlightColor, setHighlightColor] = useState(HIGHLIGHT_COLORS[0]);
  const [underlineColor, setUnderlineColor] = useState(UNDERLINE_COLORS[0]);
  const [selTrigger, setSelTrigger] = useState(null); // { pageNumber, x, y } | null
  const savedSelectionRef = useRef(null); // capture selection data before click clears it
  const lastDetectedText = useRef(''); // avoid re-triggering on same selection

  useEffect(() => {
    setSelTrigger(null);
    savedSelectionRef.current = null;
    lastDetectedText.current = '';
  }, [tool, currentPage, filePath, rangeActive]);
  useEffect(() => {
    if (tool !== 'highlight' && tool !== 'underline') return;
    if (getRangeSelectState().active) return;
    const id = setInterval(() => {
      // Selecting이 켜지는 즉시 멈춤
      if (getRangeSelectState().active) {
        setSelTrigger(null);
        savedSelectionRef.current = null;
        lastDetectedText.current = '';
        return;
      }
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        // Selection gone — hide trigger
        if (lastDetectedText.current) {
          setSelTrigger(null);
          savedSelectionRef.current = null;
          lastDetectedText.current = '';
        }
        return;
      }
      const text = sel.toString().trim();
      if (text === lastDetectedText.current) return; // already showing trigger for this
      const range = sel.getRangeAt(0);
      const ancestor = range.commonAncestorContainer;
      const ancestorEl = ancestor.nodeType === 3 ? ancestor.parentElement : ancestor;
      const pageEl = ancestorEl?.closest?.('.pdf-annotator__page-wrapper');
      if (!pageEl) return;
      const pageNumber = pageEl.dataset?.page;
      if (pageNumber == null) return;

      const canvasRect = getPageCanvasRect(pageEl);
      if (!canvasRect) return;

      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
      if (rects.length === 0) return;

      lastDetectedText.current = text;
      savedSelectionRef.current = {
        pageNumber: Number(pageNumber),
        text,
        rects: rects.map((r) => ({
          x: (r.left - canvasRect.left) / canvasRect.width,
          y: (r.top - canvasRect.top) / canvasRect.height,
          w: r.width / canvasRect.width,
          h: r.height / canvasRect.height,
        })),
      };

      const lastRect = rects[rects.length - 1];
      const vw = window.innerWidth,
        vh = window.innerHeight;
      const triggerW = 280,
        triggerH = 40,
        gap = 8;
      let tx = lastRect.right + gap;
      let ty = lastRect.bottom + gap;
      if (tx + triggerW > vw - gap) tx = lastRect.left - triggerW - gap;
      tx = Math.max(gap, Math.min(tx, vw - triggerW - gap));
      if (ty + triggerH > vh - gap) ty = lastRect.top - triggerH - gap;
      ty = Math.max(gap, Math.min(ty, vh - triggerH - gap));

      setSelTrigger({ pageNumber: Number(pageNumber), x: tx, y: ty });
    }, 250);
    return () => clearInterval(id);
  }, [tool, rangeActive]);
  const confirmSelection = useCallback(() => {
    const data = savedSelectionRef.current;
    if (!data || data.rects.length === 0) return;

    const isHighlight = tool === 'highlight';

    // Group rects by line (similar top coordinate)
    const sorted = [...data.rects].sort((a, b) => a.y - b.y);
    const lineHeight = sorted[0].h || 0.01;
    const tolerance = lineHeight * 0.5;
    const lines = [];
    let currentLine = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
      if (Math.abs(sorted[i].y - currentLine[0].y) < tolerance) {
        currentLine.push(sorted[i]);
      } else {
        lines.push(currentLine);
        currentLine = [sorted[i]];
      }
    }
    lines.push(currentLine);

    for (const lineRects of lines) {
      let minX = Infinity,
        maxX = -Infinity;
      let top = Infinity,
        bottom = -Infinity;
      for (const r of lineRects) {
        minX = Math.min(minX, r.x);
        maxX = Math.max(maxX, r.x + r.w);
        top = Math.min(top, r.y);
        bottom = Math.max(bottom, r.y + r.h);
      }
      const annotation = {
        filePath,
        pageNumber: data.pageNumber,
        type: tool,
        color: isHighlight ? highlightColor.bg : underlineColor.color,
        style: isHighlight ? undefined : underlineColor.style,
        text: data.text,
        rect: {
          x: minX,
          y: top,
          w: maxX - minX,
          h: bottom - top,
        },
      };
      saveAnnotation(annotation).then((saved) => {
        setAnnotations((prev) => [...prev, saved]);
      });
    }

    setSelTrigger(null);
    savedSelectionRef.current = null;
    window.getSelection()?.removeAllRanges();
  }, [tool, filePath, highlightColor, underlineColor, setAnnotations]);

  return (
    <>
      {/* Selection trigger — floating confirm toolbar (highlight / underline 전용) */}
      {selTrigger && (tool === 'highlight' || tool === 'underline') && (
        <div
          className="pdf-annotator__sel-trigger"
          style={{
            position: 'fixed',
            left: selTrigger.x,
            top: selTrigger.y,
            zIndex: 200,
          }}
        >
          <div className="pdf-annotator__sel-trigger-inner">
            {(tool === 'highlight' || tool === 'underline') && (
              <>
                {tool === 'highlight' &&
                  HIGHLIGHT_COLORS.map((c) => (
                    <button
                      key={c.id}
                      className={
                        'pdf-annotator__sel-swatch' +
                        (highlightColor.id === c.id ? ' pdf-annotator__sel-swatch--active' : '')
                      }
                      style={{ backgroundColor: c.bg }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setHighlightColor(c)}
                      title={c.name}
                    />
                  ))}
                {tool === 'underline' &&
                  UNDERLINE_COLORS.map((c) => (
                    <button
                      key={c.id}
                      className={
                        'pdf-annotator__sel-swatch' +
                        (underlineColor.id === c.id ? ' pdf-annotator__sel-swatch--active' : '')
                      }
                      style={{ borderBottom: `3px solid ${c.color}` }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setUnderlineColor(c)}
                      title={c.name}
                    />
                  ))}
                <button
                  className="pdf-annotator__sel-confirm"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={confirmSelection}
                >
                  {tool === 'highlight' ? '🖍️' : '⎁'} Apply
                </button>
                <button
                  className="pdf-annotator__sel-cancel"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setSelTrigger(null);
                    savedSelectionRef.current = null;
                    window.getSelection()?.removeAllRanges();
                  }}
                >
                  ✕
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
