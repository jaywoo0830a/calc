import { useState, useEffect } from 'react';
import { IS_TOUCH_PRIMARY } from '../../lib/device.js';
import { warmMl } from '../../lib/docScan.js';
import { getPageCanvasRect } from '../../lib/pdfAnnotator.js';

export default function usePagePlacement({
  tool,
  currentPage,
  pageRefs,
  setDraft,
  setImageChoice,
  pendingImageRef,
  setConceptCapture,
}) {
  const [aim, setAim] = useState(null); // 터치 기기 배치 조준선 { kind: 'comment'|'image', pageNumber, px, py }

  useEffect(() => setAim(null), [tool, currentPage]);
  function place(kind, pageNumber, px, py, touch) {
    const page = pageRefs.current[pageNumber];
    if (!page) return;
    const rect = getPageCanvasRect(page) || page.getBoundingClientRect();
    const normalized = (v) => (touch ? Math.max(0.01, Math.min(0.99, v)) : v);
    const point = {
      pageNumber,
      x: normalized((px - rect.left) / rect.width),
      y: normalized((py - rect.top) / rect.height),
    };
    const position = (w, h) => ({
      px: Math.min(Math.max(px, 8), window.innerWidth - w),
      py: Math.min(Math.max(py, 8), window.innerHeight - h),
    });
    if (kind === 'comment') setDraft({ ...point, ...position(240, 200) });
    else {
      pendingImageRef.current = point;
      setImageChoice(position(220, 90));
    }
  }
  function handlePageClick(pageNumber) {
    return (e) => {
      if (tool === 'concept') {
        setConceptCapture({
          pageNumber,
          px: Math.min(Math.max(e.clientX + 10, 8), window.innerWidth - 260),
          py: Math.min(Math.max(e.clientY + 14, 8), window.innerHeight - 220),
        });

        return;
      }
      if (tool !== 'image' && tool !== 'comment') return;
      if (tool === 'image') warmMl();
      if (IS_TOUCH_PRIMARY) {
        setAim({
          kind: tool,
          pageNumber,
          px: Math.min(Math.max(e.clientX, 12), window.innerWidth - 12),
          py: Math.min(Math.max(e.clientY, 12), window.innerHeight - 12),
        });
      } else place(tool, pageNumber, e.clientX, e.clientY, false);
    };
  }
  function confirmAim() {
    if (!aim) return;
    place(aim.kind, aim.pageNumber, aim.px, aim.py, true);
    setAim(null);
  }

  return { aim, setAim, confirmAim, handlePageClick };
}
